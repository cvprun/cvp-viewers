import {makeFakeSource} from '@/test/fake-source';
import FontPane from '@/components/panes/FontPane';
import {fileTypeContext} from '@/lib/viewers/registry';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/panes/FontPane',
  component: FontPane,
  decorators: [
    Story => (
      <div style={{height: '70vh', width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FontPane>;

export default meta;
type Story = StoryObj<typeof meta>;

/** \ud3f0\ud2b8\ub294 \ud1b5\uc9f8\ub85c \uc788\uc5b4\uc57c \ub4f1\ub85d\ub41c\ub2e4 — \uc2a4\ud1a0\ub9ac\uc5d0\uc11c\ub294 \ube48 \ubc84\ud37c\ub77c \uc628\uc804\ud55c \ubbf8\ub9ac\ubcf4\uae30\uac00 \uc544\ub2c8\ub2e4. */
export const Sample: Story = {
  args: {
    source: makeFakeSource({name: 'Inter.woff2', declaredMime: 'font/woff2'}),
    ctx: fileTypeContext('Inter.woff2', 'font/woff2'),
    data: new ArrayBuffer(64),
  },
};
