import {makeFakeSource} from '@/test/fake-source';
import CsvPane from '@/components/panes/CsvPane';
import {fileTypeContext} from '@/lib/viewers/registry';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/panes/CsvPane',
  component: CsvPane,
  decorators: [
    Story => (
      <div style={{height: '70vh', width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CsvPane>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Table: Story = {
  args: {
    source: makeFakeSource({
      name: 'rows.csv',
      text: 'name,age,city\nkim,30,seoul\npark,41,busan\n',
    }),
    ctx: fileTypeContext('rows.csv', 'text/csv'),
  },
};
