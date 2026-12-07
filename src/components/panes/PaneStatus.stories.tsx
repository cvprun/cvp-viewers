import PaneStatus from '@/components/panes/PaneStatus';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/panes/PaneStatus',
  component: PaneStatus,
  decorators: [
    Story => (
      <div style={{height: 240, width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PaneStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = {args: {loading: true}};
export const Failed: Story = {args: {error: 'Failed to read the file'}};
