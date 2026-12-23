// Oblique projection of the visible faces of each row. The same view
// coordinates place the SVG text, including when the render scale drops.
struct Row { rect: vec4f, paint: vec4f }
@group(0) @binding(0) var<uniform> rows: array<Row, 7>;
struct Vertex { @builtin(position) pos:vec4f, @location(0) color:vec3f }

@vertex fn vertex(@builtin(vertex_index) i:u32, @builtin(instance_index) instance:u32) -> Vertex {
  let row=rows[instance];
  let corner=array<u32,6>(0,1,2,2,1,3)[i%6];
  let u=f32(corner%2);
  let v=f32(corner/2);
  let face=i/6;
  var local=vec3f(u,v,0.);
  var light=1.;
  if(face==0){ local=vec3f(u,1.,v); light=0.62; }
  if(face==1){ local=vec3f(0.,v,u); light=0.8; }
  let world=local*vec3f(row.rect.z,46.,row.rect.w);
  let xy=row.rect.xy+world.xy+vec2f(-world.z,world.z);
  let screen=vec2f(xy.x,xy.y-0.14*xy.x);
  return Vertex(vec4f(screen.x/300.-1.,1.-screen.y/180.,0.,1.),row.paint.rgb*light);
}
@fragment fn fragment(input:Vertex)->@location(0) vec4f {
 return vec4f(input.color,1.);
}
