import {makeFakeSource} from '@/test/fake-source';
import JsonTreePane from '@/components/panes/JsonTreePane';
import {fileTypeContext} from '@/lib/viewers/registry';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/panes/JsonTreePane',
  component: JsonTreePane,
  decorators: [
    Story => (
      <div style={{height: '70vh', width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof JsonTreePane>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Tree: Story = {
  args: {
    source: makeFakeSource({
      name: 'config.json',
      text: JSON.stringify(
        {name: 'cvp', tags: ['vision', 'ml'], nested: {enabled: true, retries: 3}},
        null,
        0
      ),
    }),
    ctx: fileTypeContext('config.json', 'application/json'),
  },
};

/** \uc55e\ubd80\ubd84\ub9cc \uc77d\uc5b4 \uc720\ud6a8\ud55c JSON \uc774 \uc544\ub2c8\uba74 \uc6d0\ubb38\uc744 \uadf8\ub300\ub85c \ubcf4\uc5ec \uc900\ub2e4. */
export const Unparsable: Story = {
  args: {
    source: makeFakeSource({name: 'broken.json', text: '{"name": "cvp",'}),
    ctx: fileTypeContext('broken.json', 'application/json'),
  },
};
