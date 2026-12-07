import {makeFakeSource} from '@/test/fake-source';
import AudioPane from '@/components/panes/AudioPane';
import {fileTypeContext} from '@/lib/viewers/registry';

import type {Meta, StoryObj} from '@storybook/react-vite';

import {toneWav} from '@/test/story-media';

const meta = {
  title: 'components/panes/AudioPane',
  component: AudioPane,
  decorators: [
    Story => (
      <div style={{height: '70vh', width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AudioPane>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Player: Story = {
  args: {
    source: makeFakeSource({name: 'tone.wav'}),
    ctx: fileTypeContext('tone.wav', 'audio/wav'),
    objectUrl: toneWav(),
  },
};
