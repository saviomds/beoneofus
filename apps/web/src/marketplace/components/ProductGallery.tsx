'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import type { ProductImage } from '../types';
import { useLanguage } from '../../lib/i18n';
import { pickLocalized } from '../services/i18n';

export function ProductGallery({ images, label }: { images: ProductImage[]; label: string }) {
  const { lang } = useLanguage();
  const [active, setActive] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const zoomButtonRef = useRef<HTMLButtonElement>(null);
  const image = images[active];
  const change = (step: number) => setActive((index) => (index + step + images.length) % images.length);
  const en = lang !== 'fr';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (zoomed && !dialog.open) dialog.showModal();
    if (!zoomed && dialog.open) dialog.close();
  }, [zoomed]);

  if (!images.length) return <div className="grid aspect-square place-items-center rounded-2xl bg-[var(--mkt-surface-2)] text-sm text-[var(--mkt-ink-muted)]">{en ? 'Product image unavailable' : 'Image du produit indisponible'}</div>;

  return <div className="space-y-3">
    <div className="relative aspect-square overflow-hidden rounded-2xl bg-[var(--mkt-surface-2)]" onTouchStart={(event) => setTouchStart(event.touches[0]?.clientX ?? null)} onTouchEnd={(event) => {
      if (touchStart === null) return;
      const delta = event.changedTouches[0]?.clientX - touchStart;
      if (typeof delta === 'number' && Math.abs(delta) > 45 && images.length > 1) change(delta < 0 ? 1 : -1);
      setTouchStart(null);
    }}>
      <Image src={image.url} alt={pickLocalized(image.alt, lang)} fill priority sizes="(max-width: 768px) 100vw, 55vw" className="object-cover" />
      {images.length > 1 && <><button type="button" onClick={() => change(-1)} aria-label={en ? 'Previous image' : 'Image précédente'} className="mkt-focus-ring absolute left-3 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-900 shadow"><ChevronLeft size={20}/></button><button type="button" onClick={() => change(1)} aria-label={en ? 'Next image' : 'Image suivante'} className="mkt-focus-ring absolute right-3 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-900 shadow"><ChevronRight size={20}/></button></>}
      <button ref={zoomButtonRef} type="button" onClick={() => setZoomed(true)} aria-label={en ? 'Zoom product image' : 'Agrandir l’image du produit'} className="mkt-focus-ring absolute bottom-3 right-3 z-10 grid h-10 w-10 place-items-center rounded-full bg-white/90 text-slate-900 shadow"><Maximize2 size={17}/></button>
    </div>
    {images.length > 1 && <div className="flex gap-2 overflow-x-auto pb-1" aria-label={en ? 'Product image thumbnails' : 'Miniatures du produit'}>{images.map((item, index) => <button key={item.id} type="button" onClick={() => setActive(index)} aria-label={`${en ? 'View image' : 'Voir l’image'} ${index + 1}`} aria-current={active === index ? 'true' : undefined} className={`mkt-focus-ring relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${active === index ? 'border-[var(--mkt-blue)]' : 'border-transparent'}`}><Image src={item.url} alt={pickLocalized(item.alt, lang)} fill sizes="64px" className="object-cover"/></button>)}</div>}
    <p className="sr-only" aria-live="polite">{label}, {active + 1} {en ? 'of' : 'sur'} {images.length}</p>
    <dialog ref={dialogRef} aria-label={en ? 'Product image zoom' : 'Agrandissement de l’image'} className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-4 text-white backdrop:bg-black/90" onClose={() => { setZoomed(false); requestAnimationFrame(() => zoomButtonRef.current?.focus()); }} onKeyDown={(event) => { if (event.key === 'ArrowRight') change(1); if (event.key === 'ArrowLeft') change(-1); }}><button type="button" onClick={() => dialogRef.current?.close()} className="mkt-focus-ring absolute right-4 top-4 z-10 grid h-11 w-11 place-items-center rounded-full bg-white text-slate-900" aria-label={en ? 'Close zoom' : 'Fermer l’agrandissement'}><X size={21}/></button><div className="relative mx-auto h-full w-full max-w-5xl"><Image src={image.url} alt={pickLocalized(image.alt, lang)} fill sizes="100vw" className="object-contain"/></div></dialog>
  </div>;
}
