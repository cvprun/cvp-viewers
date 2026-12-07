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

/**
 * 글꼴로 읽을 수 없는 바이트: 불러오지 못했다는 상태를 보인다. 제대로 그려지는 모습은 E2E(데모 견본의 Righteous)가
 * 본다. `.storybook/main.ts` 는 뼈대와 같아야 해서 `public/` 을 스토리에 내지 않는다.
 */
export const Unreadable: Story = {
  args: {
    source: makeFakeSource({name: 'broken.woff2', declaredMime: 'font/woff2'}),
    ctx: fileTypeContext('broken.woff2', 'font/woff2'),
    data: new ArrayBuffer(64),
  },
};
