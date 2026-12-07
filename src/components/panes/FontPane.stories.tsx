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
 * 데모 견본의 Righteous(SIL OFL 1.1, `public/samples/righteous/`). 글꼴은 통째로 있어야 등록되므로 스토리를 열 때
 * 파일을 받는다.
 */
export const Righteous: Story = {
  args: {
    source: makeFakeSource({name: 'Righteous-Regular.ttf', declaredMime: 'font/ttf'}),
    ctx: fileTypeContext('Righteous-Regular.ttf', 'font/ttf'),
  },
  loaders: [
    async () => ({
      data: await (
        await fetch('/samples/righteous/Righteous-Regular.ttf')
      ).arrayBuffer(),
    }),
  ],
  render: (args, {loaded}) => <FontPane {...args} data={loaded.data as ArrayBuffer} />,
};

/** 글꼴로 읽을 수 없는 바이트: 불러오지 못했다는 상태를 보인다. */
export const Unreadable: Story = {
  args: {
    source: makeFakeSource({name: 'broken.woff2', declaredMime: 'font/woff2'}),
    ctx: fileTypeContext('broken.woff2', 'font/woff2'),
    data: new ArrayBuffer(64),
  },
};
