import {makeFakeSource} from '@/test/fake-source';
import TextPane from '@/components/panes/TextPane';
import {fileTypeContext} from '@/lib/viewers/registry';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/panes/TextPane',
  component: TextPane,
  decorators: [
    Story => (
      <div style={{height: '70vh', width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TextPane>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PlainText: Story = {
  args: {
    source: makeFakeSource({
      name: 'notes.txt',
      text: '# Release notes\n\n- \uccab \uc904\n- \ub450 \ubc88\uc9f8 \uc904\n',
    }),
    ctx: fileTypeContext('notes.txt', 'text/plain'),
  },
};
