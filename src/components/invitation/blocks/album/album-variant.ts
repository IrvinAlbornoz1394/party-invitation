import type { ComponentType } from 'react';
import type { AlbumContent } from '@/domain/invitation/blocks/album';

/** Lo único que recibe una variante del bloque del álbum de los invitados. */
export interface AlbumVariantProps {
  readonly content: AlbumContent;
}

export type AlbumVariant = ComponentType<AlbumVariantProps>;
