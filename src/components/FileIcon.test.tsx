import {render} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import FileIcon from '@/components/FileIcon';

describe('FileIcon', () => {
  it('renders an image icon for image files', () => {
    const {container} = render(<FileIcon name="photo.jpg" type="image/jpeg" />);
    expect(container.querySelector('svg')).toHaveClass('text-emerald-500/70');
  });

  it('renders a point cloud icon by extension fallback', () => {
    const {container} = render(
      <FileIcon name="scan.ply" type="application/octet-stream" />
    );
    expect(container.querySelector('svg')).toHaveClass('text-violet-500/70');
  });

  it('renders a generic icon for files nothing recognises', () => {
    const {container} = render(
      <FileIcon name="firmware.rom" type="application/octet-stream" />
    );
    expect(container.querySelector('svg')).toHaveClass('text-muted-foreground/70');
  });

  it('marks archives, pdfs and fonts with their own icon', () => {
    const archive = render(
      <FileIcon name="book.cbz" type="application/octet-stream" />
    );
    expect(archive.container.querySelector('svg')).toHaveClass('text-amber-600/70');

    const pdf = render(<FileIcon name="doc.pdf" type="application/pdf" />);
    expect(pdf.container.querySelector('svg')).toHaveClass('text-red-500/70');

    const font = render(<FileIcon name="Inter.woff2" type="font/woff2" />);
    expect(font.container.querySelector('svg')).toHaveClass('text-fuchsia-500/70');
  });

  it('uses a soft stroke width', () => {
    const {container} = render(<FileIcon name="photo.jpg" type="image/jpeg" />);
    expect(container.querySelector('svg')).toHaveAttribute('stroke-width', '1.5');
  });

  it('applies a custom className', () => {
    const {container} = render(
      <FileIcon name="photo.jpg" type="image/jpeg" className="h-9 w-9" />
    );
    expect(container.querySelector('svg')).toHaveClass('h-9');
  });
});
