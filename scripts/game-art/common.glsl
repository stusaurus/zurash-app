// Shared helpers. Every shader defines vec4 image(vec2 uv): uv is 0..1 from the
// bottom left, the result is a straight-alpha sRGB colour.
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float box2(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float segment(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}
// Six-armed snowflake, distance to its strokes for a flake of radius 1.
float flake(vec2 p){
  float a=atan(p.x,p.y),s=6.2831853/6.;a=mod(a+s*.5,s)-s*.5;p=length(p)*vec2(abs(sin(a)),cos(a));
  float d=segment(p,vec2(0),vec2(0,1));
  d=min(d,segment(p,vec2(0,.42),vec2(.27,.69)));
  d=min(d,segment(p,vec2(0,.70),vec2(.20,.90)));
  return d;
}
// Distance to the nearest and second nearest scattered point, plus its id.
vec3 shards(vec2 p){vec2 i=floor(p);float a=9.,b=9.,k=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 g=i+vec2(x,y),o=g+vec2(hash(g),hash(g+7.7));float d=length(p-o);if(d<a){b=a;a=d;k=hash(g+3.1);}else if(d<b)b=d;}return vec3(a,b,k);}
