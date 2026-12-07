import {makeFakeSource} from '@/test/fake-source';
import HexPane from '@/components/panes/HexPane';
import {fileTypeContext} from '@/lib/viewers/registry';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/panes/HexPane',
  component: HexPane,
  decorators: [
    Story => (
      <div style={{height: '70vh', width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HexPane>;

export default meta;
type Story = StoryObj<typeof meta>;

const bytes = new Uint8Array(512);
for (let i = 0; i < bytes.length; i += 1) {
  bytes[i] = i % 256;
}

export const Binary: Story = {
  args: {
    source: makeFakeSource({name: 'firmware.bin', bytes}),
    ctx: fileTypeContext('firmware.bin', 'application/octet-stream'),
  },
};
