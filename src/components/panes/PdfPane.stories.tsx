import {makeFakeSource} from '@/test/fake-source';
import PdfPane from '@/components/panes/PdfPane';
import {fileTypeContext} from '@/lib/viewers/registry';

import type {Meta, StoryObj} from '@storybook/react-vite';

import {makePdf} from '@/test/sample-files';
import {blobUrl} from '@/test/story-media';

const meta = {
  title: 'components/panes/PdfPane',
  component: PdfPane,
  decorators: [
    Story => (
      <div style={{height: '70vh', width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PdfPane>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 코드로 만든 세 쪽짜리 PDF(`src/test/sample-files.ts`). pdf.js 가 Blob 주소에서 Range 로 필요한 조각만 읽는다. */
export const Document: Story = {
  args: {
    source: makeFakeSource({name: 'sample.pdf', declaredMime: 'application/pdf'}),
    ctx: fileTypeContext('sample.pdf', 'application/pdf'),
  },
  loaders: [() => ({objectUrl: blobUrl(makePdf(3), 'application/pdf')})],
  render: (args, {loaded}) => (
    <PdfPane {...args} objectUrl={loaded.objectUrl as string} />
  ),
};
