import { useEffect, useRef, useState } from 'react';

const loadedSrcCache = new Set();

/**
 * Fixed-size image wrapper with a warm shimmer placeholder while loading
 * and smooth fade-in once decoded. Prevents layout shift (CLS) on slow connections.
 */
export default function SmartImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  wrapperClassName = 'w-full h-full',
  loading = 'lazy',
  decoding = 'async',
  fetchPriority,
  width = 800,
  height = 800,
  fallback = null,
}) {
  const imgRef = useRef(null);
  const [loaded, setLoaded] = useState(() => Boolean(src && loadedSrcCache.has(src)));
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
    if (src && loadedSrcCache.has(src)) {
      setLoaded(true);
      return;
    }
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      if (src) loadedSrcCache.add(src);
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  if (errored && fallback) {
    return fallback;
  }

  const effectiveLoading = src && loadedSrcCache.has(src) ? 'eager' : loading;

  return (
    <span className={`relative block overflow-hidden bg-[#F4F1EA] ${wrapperClassName}`}>
      {!loaded && !errored && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#EFEAE0] via-[#F8F6F0] to-[#EFEAE0] animate-pulse"
        />
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading={effectiveLoading}
        decoding={decoding}
        {...(fetchPriority ? { fetchPriority } : {})}
        onLoad={() => {
          if (src) loadedSrcCache.add(src);
          setLoaded(true);
        }}
        onError={() => setErrored(true)}
        className={`${className} ${
          loaded ? 'opacity-100' : 'opacity-0 transition-opacity duration-200'
        }`}
      />
    </span>
  );
}
