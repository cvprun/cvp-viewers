import FileIcon from '@/components/FileIcon';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/FileIcon',
  component: FileIcon,
} satisfies Meta<typeof FileIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ImageFile: Story = {
  args: {
    name: 'photo.jpg',
    type: 'image/jpeg',
    className: 'h-9 w-9',
  },
};

export const VideoFile: Story = {
  args: {
    name: 'clip.mp4',
    type: 'video/mp4',
    className: 'h-9 w-9',
  },
};

export const PointCloudFile: Story = {
  args: {
    name: 'scan.ply',
    type: 'application/octet-stream',
    className: 'h-9 w-9',
  },
};

export const CsvFile: Story = {
  args: {
    name: 'results.csv',
    type: 'text/csv',
    className: 'h-9 w-9',
  },
};

export const UnknownFile: Story = {
  args: {
    name: 'archive.zip',
    type: 'application/zip',
    className: 'h-9 w-9',
  },
};

export const AllKinds: Story = {
  args: {},
  render: () => (
    <div className="flex items-center gap-3">
      <FileIcon name="photo.jpg" type="image/jpeg" className="h-9 w-9" />
      <FileIcon name="clip.mp4" type="video/mp4" className="h-9 w-9" />
      <FileIcon name="audio.mp3" type="audio/mpeg" className="h-9 w-9" />
      <FileIcon name="results.csv" type="text/csv" className="h-9 w-9" />
      <FileIcon name="data.json" type="application/json" className="h-9 w-9" />
      <FileIcon name="readme.txt" type="text/plain" className="h-9 w-9" />
      <FileIcon name="scan.ply" type="application/octet-stream" className="h-9 w-9" />
      <FileIcon name="archive.zip" type="application/zip" className="h-9 w-9" />
    </div>
  ),
};
