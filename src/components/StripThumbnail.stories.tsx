import {makeFakeSource} from '@/test/fake-source';
import StripThumbnail from '@/components/StripThumbnail';

import type {Meta, StoryObj} from '@storybook/react-vite';

import {patternImage} from '@/test/story-media';

const meta = {
  title: 'components/StripThumbnail',
  component: StripThumbnail,
} satisfies Meta<typeof StripThumbnail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Thumbnail: Story = {
  args: {
    source: makeFakeSource({
      name: 'photo.png',
      declaredMime: 'image/png',
      previewUrl: patternImage(48, 48, ''),
    }),
    fallback: <span>icon</span>,
  },
};

/** 직행 주소가 없으면(프록시 경로) 아이콘으로 남는다. */
export const FallbackOnly: Story = {
  args: {
    source: makeFakeSource({name: 'photo.png', declaredMime: 'image/png'}),
    fallback: <span>icon</span>,
  },
};
