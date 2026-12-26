// The snow crystal that marks a won rink: a bevelled flake of ice.
float shape(vec2 p){return flake(p/.80)*.80-.098;}
float height(vec2 p){float d=max(0.,-shape(p));return sqrt(clamp(d,0.,.098)*.098*2.-0.)*.55;}
vec4 over(vec4 a,vec4 b){float o=a.a+b.a*(1.-a.a);return vec4((a.rgb*a.a+b.rgb*b.a*(1.-a.a))/max(o,1e-5),o);}
vec4 image(vec2 uv){
  vec2 p=(uv-.5)*2.12;float d=shape(p);vec4 c=vec4(0);
  c=over(vec4(.05,.22,.52,smoothstep(.074,.056,d)),c);
  vec2 e=vec2(.006,0);
  vec3 n=normalize(vec3(height(p-e.xy)-height(p+e.xy),height(p-e.yx)-height(p+e.yx),2.*e.x));
  float lit=dot(n,normalize(vec3(-.5,.7,.6)));
  vec3 g=mix(vec3(.20,.58,.96),vec3(.62,.90,1.),smoothstep(-.1,.55,lit));
  g=mix(g,vec3(1.),smoothstep(.55,.95,lit));
  g=mix(g,vec3(1.),exp(-dot(p,p)*9.)*.5);
  c=over(vec4(g,smoothstep(.008,-.008,d)),c);
  return c;
}
