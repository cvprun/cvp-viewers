import {makeFakeSource} from '@/test/fake-source';
import VideoPane from '@/components/panes/VideoPane';
import {fileTypeContext} from '@/lib/viewers/registry';

import type {Meta, StoryObj} from '@storybook/react-vite';

import {recordClip} from '@/test/story-media';

const meta = {
  title: 'components/panes/VideoPane',
  component: VideoPane,
  decorators: [
    Story => (
      <div style={{height: '70vh', width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof VideoPane>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 캔버스를 2초 녹화한 WebM. 녹화하는 동안 스토리가 늦게 뜬다. */
export const Clip: Story = {
  args: {
    source: makeFakeSource({name: 'clip.webm'}),
    ctx: fileTypeContext('clip.webm', 'video/webm'),
  },
  loaders: [async () => ({objectUrl: await recordClip(2)})],
  render: (args, {loaded}) => (
    <VideoPane {...args} objectUrl={loaded.objectUrl as string} />
  ),
};
