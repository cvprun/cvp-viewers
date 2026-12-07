import {makeFakeSource} from '@/test/fake-source';
import PointCloudPane from '@/components/panes/PointCloudPane';
import {fileTypeContext} from '@/lib/viewers/registry';

import type {Meta, StoryObj} from '@storybook/react-vite';

import {makePly} from '@/test/sample-files';

const meta = {
  title: 'components/panes/PointCloudPane',
  component: PointCloudPane,
  decorators: [
    Story => (
      <div style={{height: '70vh', width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PointCloudPane>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {
    source: makeFakeSource({name: 'cloud.ply'}),
    ctx: fileTypeContext('cloud.ply', 'application/octet-stream'),
    data: new ArrayBuffer(0),
  },
};

/** 코드로 만든 색 있는 토러스(ASCII PLY, 점 4,000 개). */
export const Torus: Story = {
  args: {
    source: makeFakeSource({name: 'torus.ply'}),
    ctx: fileTypeContext('torus.ply', 'application/octet-stream'),
    data: makePly().buffer,
  },
};
