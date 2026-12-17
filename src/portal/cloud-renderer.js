import { bakeField, flightShader } from './cloud-volume.js';

const FIELD_SIZE = 64;

// One small compositing surface shares the existing renderer's adapter,
// queue and device. No second Three renderer or full-size 4K render target.
export function cloudResolution(width, height, density) {
  const scale = Math.min(density, 1760 / Math.max(width, height),
    Math.sqrt(846400 / (width * height)));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

export async function prepareCloudRenderer(device, image) {
  const format = navigator.gpu.getPreferredCanvasFormat();
  const bake = device.createShaderModule({label:'云隙 · 密度场', code:bakeField});
  const module = device.createShaderModule({label:'云隙 · 日照与金尘', code:flightShader});
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const bindings = device.createBindGroupLayout({entries:[
    {binding:0, visibility:VERTEX|FRAGMENT, buffer:{type:'uniform'}},
    {binding:1, visibility:FRAGMENT, texture:{viewDimension:'3d'}},
    {binding:2, visibility:FRAGMENT, texture:{}},
    {binding:3, visibility:FRAGMENT, sampler:{}},
  ]});
  const layout = device.createPipelineLayout({bindGroupLayouts:[bindings]});
  const blend = {srcFactor:'one', dstFactor:'one-minus-src-alpha'};
  const [generator, clouds, dust] = await Promise.all([
    device.createComputePipelineAsync({layout:'auto', compute:{module:bake,entryPoint:'build'}}),
    device.createRenderPipelineAsync({
      layout, vertex:{module,entryPoint:'screen'},
      fragment:{module,entryPoint:'fly',targets:[{format}]},
    }),
    device.createRenderPipelineAsync({
      layout, vertex:{module,entryPoint:'mote'}, primitive:{topology:'triangle-strip'},
      fragment:{module,entryPoint:'dust',targets:[{format,blend:{color:blend,alpha:blend}}]},
    }),
    image.decode(),
  ]);

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgpu');
  if (!context) throw Error('WebGPU compositing surface unavailable');
  const tex = GPUTextureUsage;
  const density = device.createTexture({
    label:'云隙 · 三维噪声', dimension:'3d', size:[FIELD_SIZE,FIELD_SIZE,FIELD_SIZE],
    format:'rgba8unorm', usage:tex.STORAGE_BINDING|tex.TEXTURE_BINDING,
  });
  const sky = device.createTexture({
    label:'云隙 · 天光', size:[image.naturalWidth,image.naturalHeight],
    format:'rgba8unorm', usage:tex.COPY_DST|tex.TEXTURE_BINDING|tex.RENDER_ATTACHMENT,
  });
  const parameters = device.createBuffer({size:32,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.UNIFORM});
  const frame = new Float32Array(8);
  const style = device.createSampler({
    minFilter:'linear',magFilter:'linear',addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat',
  });
  const group = device.createBindGroup({layout:bindings,entries:[
    {binding:0,resource:{buffer:parameters}},
    {binding:1,resource:density.createView()},
    {binding:2,resource:sky.createView()},
    {binding:3,resource:style},
  ]});
  let active = false;
  function stop() {
    if (!active) return;
    context.unconfigure();
    canvas.remove();
    active = false;
  }
  function dispose() {
    stop();
    density.destroy();
    sky.destroy();
    parameters.destroy();
  }
  try {
    device.queue.copyExternalImageToTexture({source:image},{texture:sky},[sky.width,sky.height]);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(generator);
    pass.setBindGroup(0,device.createBindGroup({
      layout:generator.getBindGroupLayout(0),entries:[{binding:0,resource:density.createView()}],
    }));
    pass.dispatchWorkgroups(FIELD_SIZE/4,FIELD_SIZE/4,FIELD_SIZE/4);
    pass.end();
    device.queue.submit([encoder.finish()]);
  } catch(error) {
    dispose();
    throw error;
  }

  function draw(root, u, cover, wind = 0) {
    const [w,h] = cloudResolution(innerWidth,innerHeight,devicePixelRatio);
    if (canvas.width!==w || canvas.height!==h) {
      canvas.width=w;
      canvas.height=h;
    }
    if (!active) {
      context.configure({device,format,alphaMode:'premultiplied'});
      root.append(canvas);
      active=true;
    }
    frame[0]=w;
    frame[1]=h;
    frame[2]=u;
    frame[3]=cover;
    frame[4]=wind;
    device.queue.writeBuffer(parameters,0,frame);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({colorAttachments:[{
      view:context.getCurrentTexture().createView(),
      clearValue:[0,0,0,0], loadOp:'clear',storeOp:'store',
    }]});
    pass.setPipeline(clouds);
    pass.setBindGroup(0,group);
    pass.draw(3);
    pass.setPipeline(dust);
    pass.draw(4,164);
    pass.end();
    device.queue.submit([encoder.finish()]);
  }
  return {draw,stop,dispose};
}
