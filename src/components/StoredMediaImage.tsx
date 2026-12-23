import { useEffect, useState } from 'react';
import type { ImgHTMLAttributes } from 'react';
import type { QuoteLineImage } from '../types';
import { readDesktopImageDataUrl } from '../utils/desktopMedia';

interface StoredMediaImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  image?: QuoteLineImage;
  fallbackSrc?: string;
}

export function StoredMediaImage({ image, fallbackSrc, ...props }: StoredMediaImageProps) {
  const [source, setSource] = useState<string | undefined>(image?.dataUrl ?? fallbackSrc);

  useEffect(() => {
    let active = true;
    setSource(image?.dataUrl ?? fallbackSrc);
    void readDesktopImageDataUrl(image).then((next) => {
      if (active && next) setSource(next);
    }).catch(() => {
      if (active) setSource(fallbackSrc);
    });
    return () => { active = false; };
  }, [fallbackSrc, image?.dataUrl, image?.mediaId, image?.mimeType]);

  return source ? <img {...props} src={source} /> : null;
}
