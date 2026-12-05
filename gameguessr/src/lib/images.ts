// IGDB image sizes: https://api-docs.igdb.com/#images
export type ImageSize =
  | 'micro'
  | 'thumb'
  | 'cover_small'
  | 'cover_big'
  | 'screenshot_med'
  | 'screenshot_big'
  | 'screenshot_huge'
  | '720p'
  | '1080p'

export function igdbImage(imageId: string, size: ImageSize, retina = false): string {
  return `https://images.igdb.com/igdb/image/upload/t_${size}${retina ? '_2x' : ''}/${imageId}.jpg`
}

/** Responsive srcset for a screenshot shown up to ~1100px wide. */
export function screenshotSrcSet(imageId: string): string {
  return [
    `${igdbImage(imageId, 'screenshot_med')} 569w`,
    `${igdbImage(imageId, '720p')} 1280w`,
    `${igdbImage(imageId, '1080p')} 1920w`,
  ].join(', ')
}
