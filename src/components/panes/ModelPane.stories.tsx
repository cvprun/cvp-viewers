import {makeFakeSource} from '@/test/fake-source';
import ModelPane from '@/components/panes/ModelPane';
import {fileTypeContext} from '@/lib/viewers/registry';

import type {Meta, StoryObj} from '@storybook/react-vite';

import {makeBoxStep} from '@/test/sample-files';
import {makeGlb} from '@/test/story-media';

const meta = {
  title: 'components/panes/ModelPane',
  component: ModelPane,
  decorators: [
    Story => (
      <div style={{height: '70vh', width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ModelPane>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {
    source: makeFakeSource({name: 'part.stl'}),
    ctx: fileTypeContext('part.stl', 'application/octet-stream'),
    data: new ArrayBuffer(0),
  },
};

/** 코드로 만든 20 mm 상자(STEP AP214). occt-import-js(WebAssembly)가 읽는다. */
export const StepBox: Story = {
  args: {
    source: makeFakeSource({name: 'box.step'}),
    ctx: fileTypeContext('box.step', 'application/octet-stream'),
    data: makeBoxStep().buffer,
  },
};

/** three 의 GLTFExporter 로 만든 토러스 매듭(GLB). */
export const Glb: Story = {
  args: {
    source: makeFakeSource({name: 'knot.glb'}),
    ctx: fileTypeContext('knot.glb', 'model/gltf-binary'),
  },
  loaders: [async () => ({data: await makeGlb()})],
  render: (args, {loaded}) => <ModelPane {...args} data={loaded.data as ArrayBuffer} />,
};
