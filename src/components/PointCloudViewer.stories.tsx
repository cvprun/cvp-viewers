import PointCloudViewer from '@/components/PointCloudViewer';

import type {Meta, StoryObj} from '@storybook/react-vite';

import {makePly} from '@/test/sample-files';

const meta = {
  title: 'components/PointCloudViewer',
  component: PointCloudViewer,
  args: {data: makePly().buffer, fileName: 'torus.ply'},
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    Story => (
      <div style={{width: '100%', height: '500px', background: '#0f0f1a'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PointCloudViewer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {},
};

export const WithCustomBackground: Story = {
  args: {
    backgroundColor: '#0d1b2a',
    colorMap: 'height',
  },
};

export const LargePointSize: Story = {
  args: {
    pointSize: 3.0,
    backgroundColor: '#1a1a2e',
    colorMap: 'original',
  },
};

export const HeightColorMap: Story = {
  args: {
    colorMap: 'height',
    backgroundColor: '#111827',
  },
};

export const IntensityColorMap: Story = {
  args: {
    colorMap: 'intensity',
    backgroundColor: '#0a0a0a',
  },
};
