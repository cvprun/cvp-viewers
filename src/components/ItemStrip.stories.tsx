import {makeFakeSource} from '@/test/fake-source';
import ItemStrip from '@/components/ItemStrip';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/ItemStrip',
  component: ItemStrip,
  decorators: [
    Story => (
      <div style={{height: '70vh', width: 240}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ItemStrip>;

export default meta;
type Story = StoryObj<typeof meta>;

const files = [
  makeFakeSource({name: 'cover.png', declaredMime: 'image/png'}),
  makeFakeSource({name: 'page_1.png', declaredMime: 'image/png'}),
  makeFakeSource({name: 'page_2.png', declaredMime: 'image/png'}),
  makeFakeSource({name: 'notes.txt', declaredMime: 'text/plain'}),
  makeFakeSource({name: 'model.stl', declaredMime: 'application/octet-stream'}),
];

export const Mixed: Story = {args: {items: files, index: 1}};
