import shader from "./rows.wgsl";
import type { Block } from "./model";

export async function createRenderer(
  canvas: HTMLCanvasElement,
  adapter: GPUAdapter,
  signal: AbortSignal,
  fail: () => void
) {
  const device = await adapter.requestDevice();
  if (signal.aborted) {
    device.destroy();
    return;
  }
  const context = canvas.getContext("webgpu");
  const dispose = () => {
    canvas.removeAttribute("data-ready");
    context?.unconfigure();
    device.destroy();
  };
  signal.addEventListener("abort", dispose, { once: true });
  void device.lost.then(() => {
    if (!signal.aborted) fail();
  });
  device.addEventListener(
    "uncapturederror",
    (event) => {
      event.preventDefault();
      fail();
    },
    { signal }
  );
  if (!context) {
    fail();
    return;
  }
  const format = navigator.gpu.getPreferredCanvasFormat();
  const shaderModule = device.createShaderModule({ code: shader.wgsl });
  const pipeline = await device.createRenderPipelineAsync({
    layout: "auto",
    vertex: { module: shaderModule, entryPoint: "vertex" },
    fragment: { module: shaderModule, entryPoint: "fragment", targets: [{ format }] },
  });
  if (signal.aborted) return;
  const values = new Float32Array(7 * 8);
  const buffer = device.createBuffer({
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const bindings = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer } }],
  });
  const style = getComputedStyle(canvas);
  const colors = [1, 2, 3].map((i) =>
    style
      .getPropertyValue("--row-" + i)
      .trim()
      .split(/\s+/)
      .map((c) => Number(c) / 255)
  );
  context.configure({ device, format, alphaMode: "premultiplied" });
  return (blocks: Block[], scale: number) => {
    if (signal.aborted) return;
    const width = Math.max(1, Math.round(canvas.clientWidth * scale));
    if (canvas.width !== width) {
      canvas.width = width;
      canvas.height = Math.round(width * 0.6);
    }
    blocks.forEach(({ x, y, width, dept }, i) =>
      values.set([x, y, width, 10, ...colors[dept - 1], 1], 8 * i)
    );
    device.queue.writeBuffer(buffer, 0, values);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: context.getCurrentTexture().createView(),
          clearValue: [0, 0, 0, 0],
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindings);
    pass.draw(18, blocks.length);
    pass.end();
    device.queue.submit([encoder.finish()]);
    canvas.dataset.ready = "true";
  };
}
