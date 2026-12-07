import {type HTMLAttributes} from 'react';

import {type VariantProps} from 'class-variance-authority';

import {badgeVariants} from '@/ui/badge.variants';
import {cn} from '@/ui/cn';

export interface BadgeProps
  extends HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

export function Badge({className, variant, ...props}: BadgeProps) {
  return <div className={cn(badgeVariants({variant}), className)} {...props} />;
}
