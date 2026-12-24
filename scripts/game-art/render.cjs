// Draws the ice wall, the gold star, the rinks and the snow crystal with small
// WebGL shaders and writes PNG files. pack.py turns them into the game's WebP.
//
//   node scripts/game-art/render.cjs <outDir> [name ... or a part of it]
//   python3 scripts/game-art/pack.py <outDir>
//   CHROMIUM_PATH=/path/to/chromium selects a browser other than Playwright's.
const { chromium } = require("playwright");
const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { fields, stageRinks } = require("./shape.cjs");

const JOBS = {
  wall: { size: [512, 576], samples: 3 },
  star: { size: [420, 420], samples: 3 },
  rink: { size: [1568, 1568], samples: 2 },
  crystal: { size: [256, 256], samples: 3 },
  block: { size: [512, 576], samples: 3 },
  socket: { size: [384, 384], samples: 3 },
  portal: { size: [384, 384], samples: 3 },
  mitten: { size: [384, 384], samples: 3 },
};

// One rink for every shape among the stages, 160 pixels to a cell.
for (const [name, board] of stageRinks())
  JOBS[name] = {
    shader: "rink", samples: 2, board,
    size: [board.width, board.height].map((cells) => Math.round((cells + 0.84) * 160)),
  };

async function draw(page, name, { size, samples, board, shader = name }) {
  const source = (board ? "#define SHAPED\n" : "") +
    readFileSync(join(__dirname, "common.glsl"), "utf8") +
    readFileSync(join(__dirname, `${shader}.glsl`), "utf8");
  const url = await page.evaluate(
    async ({ source, size: [w, h], samples, shape }) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const gl = canvas.getContext("webgl2", {
        premultipliedAlpha: true,
        preserveDrawingBuffer: true,
        antialias: false,
      });
      const compile = (type, text) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
          throw Error(gl.getShaderInfoLog(shader));
        return shader;
      };
      const program = gl.createProgram();
      gl.attachShader(program, compile(gl.VERTEX_SHADER,
        "#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0,1);}"));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER,
        `#version 300 es\nprecision highp float;\n#define SAMPLES ${samples}\nuniform vec2 res;out vec4 color;\n${source}
void main(){vec4 sum=vec4(0);for(int y=0;y<SAMPLES;y++)for(int x=0;x<SAMPLES;x++){
vec2 at=gl_FragCoord.xy-.5+(vec2(x,y)+.5)/float(SAMPLES);vec4 c=image(at/res);sum+=vec4(c.rgb*c.a,c.a);}
color=sum/float(SAMPLES*SAMPLES);}`));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const at = gl.getAttribLocation(program, "p");
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(gl.getUniformLocation(program, "res"), w, h);
      if (shape) {
        const bytes = Uint8Array.from(atob(shape.data), (letter) => letter.charCodeAt(0));
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, ...shape.size, 0, gl.RG, gl.FLOAT, new Float32Array(bytes.buffer));
        for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST);
        gl.uniform2f(gl.getUniformLocation(program, "cells"), ...shape.cells);
      }
      gl.viewport(0, 0, w, h);
      gl.enable(gl.SCISSOR_TEST);
      // Small tiles keep a software renderer responsive.
      for (let y = 0; y < h; y += 98)
        for (let x = 0; x < w; x += 98) {
          gl.scissor(x, y, 98, 98);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.finish();
        }
      return canvas.toDataURL("image/png");
    },
    { source, size, samples, shape: board ? fields(board) : null },
  );
  return Buffer.from(url.split(",")[1], "base64");
}

(async () => {
  const [out, ...names] = process.argv.slice(2);
  if (!out) throw Error("Usage: node scripts/game-art/render.cjs <outDir> [name ...]");
  const target = resolve(out);
  mkdirSync(target, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  try {
    const page = await browser.newPage();
    for (const name of Object.keys(JOBS).filter((job) => !names.length || names.some((part) => job.includes(part)))) {
      const started = Date.now();
      writeFileSync(join(target, `${name}.png`), await draw(page, name, JOBS[name]));
      console.log(`${name}.png ${Date.now() - started}ms`);
    }
  } finally {
    await browser.close();
  }
})();
