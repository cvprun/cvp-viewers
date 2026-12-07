import ImageViewer from '@/components/ImageViewer';

import type {Meta, StoryObj} from '@storybook/react-vite';

import {patternImage} from '@/test/story-media';

const meta = {
  title: 'components/ImageViewer',
  component: ImageViewer,
  decorators: [
    Story => (
      <div style={{height: '80vh', width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ImageViewer>;

export default meta;
type Story = StoryObj<typeof meta>;

// 1024×768 시험 패턴
export const Photo: Story = {
  args: {
    src: patternImage(1024, 768),
    alt: 'test pattern',
  },
};

// 매우 가로로 긴 파노라마 — 팬/줌 확인용
export const Panorama: Story = {
  args: {
    src: patternImage(2400, 600),
    alt: 'panorama',
  },
};

// 작은 아이콘 — 원본 크기/확대 동작 확인용
export const SmallImage: Story = {
  args: {
    src: patternImage(120, 120),
    alt: 'tiny',
  },
};
