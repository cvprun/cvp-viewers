import {makeFakeSource} from '@/test/fake-source';
import TransferStats from '@/components/TransferStats';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/TransferStats',
  component: TransferStats,
  decorators: [
    Story => (
      <div style={{width: 260}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TransferStats>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 부분 읽기가 잘 듣는 모습 — 요청 몇 번에 몇 MB 로 끝난다. */
export const PartialReads: Story = {
  args: {
    source: {
      ...makeFakeSource({name: 'huge.log'}),
      stats: {requests: 4, fetchedBytes: 2 * 1024 * 1024, hits: 37, misses: 4},
    },
  },
};
