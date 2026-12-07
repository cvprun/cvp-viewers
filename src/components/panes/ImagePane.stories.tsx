import {makeFakeSource} from '@/test/fake-source';
import ImagePane from '@/components/panes/ImagePane';
import {fileTypeContext} from '@/lib/viewers/registry';

import type {Meta, StoryObj} from '@storybook/react-vite';

import {patternImage} from '@/test/story-media';

const meta = {
  title: 'components/panes/ImagePane',
  component: ImagePane,
  decorators: [
    Story => (
      <div style={{height: '70vh', width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ImagePane>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Photo: Story = {
  args: {
    source: makeFakeSource({name: 'photo.png'}),
    ctx: fileTypeContext('photo.png', 'image/png'),
    objectUrl: patternImage(1024, 768),
  },
};
