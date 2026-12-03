import { useEffect, useState } from 'react';
import { ExternalLink, Instagram, Film } from 'lucide-react';
import { api } from '../lib/api';
import SmartImage from './SmartImage';

export default function InstagramFeed() {
  const [feed, setFeed] = useState({
    configured: false,
    profileUrl: 'https://www.instagram.com/aapsarha/',
    reelsUrl: 'https://www.instagram.com/aapsarha/reels/',
    items: []
  });

  useEffect(() => {
    let active = true;
    api
      .getInstagramFeed()
      .then((data) => {
        if (active && data) setFeed(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between border-b border-[#E8E3D8] pb-4 gap-4">
        <div>
          <span className="text-[11px] font-bold text-[#C5A87E] uppercase tracking-[0.2em]">
            @aapsarha
          </span>
          <h2 className="font-serif-luxury text-2xl sm:text-4xl text-[#111111] mt-1">
            Latest Posts & Reels
          </h2>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <a
            href={feed.reelsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#EFECE4] hover:bg-[#E2DDD2] active:scale-95 text-xs font-bold uppercase tracking-wider text-[#111111] transition-all"
          >
            <Film className="w-3.5 h-3.5" />
            <span>Watch Reels</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href={feed.profileUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] active:scale-95 text-xs font-bold uppercase tracking-wider transition-all"
          >
            <Instagram className="w-3.5 h-3.5" />
            <span>Follow @aapsarha</span>
          </a>
        </div>
      </div>

      {feed.items && feed.items.length > 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          {feed.items.map((item) => (
            <a
              key={item.id}
              href={item.permalink}
              target="_blank"
              rel="noreferrer"
              className="group relative aspect-[4/5] rounded-xl overflow-hidden bg-[#F4F1EA] border border-[#E8E3D8]"
            >
              <SmartImage
                src={item.media_type === 'VIDEO' ? item.thumbnail_url || item.media_url : item.media_url}
                alt={item.caption ? item.caption.slice(0, 60) : 'Aapsarha Instagram post'}
                loading="lazy"
                decoding="async"
                width={400}
                height={500}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              {item.media_type === 'VIDEO' && (
                <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold uppercase">
                  Reel
                </span>
              )}
            </a>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E8E3D8] p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <p className="text-sm font-bold text-[#111111]">
              Live Instagram Reels & Posts Feed
            </p>
            <p className="text-xs text-[#6B6560]">
              Connect your Instagram Graph API token on the backend (`INSTAGRAM_ACCESS_TOKEN`) to stream your latest `@aapsarha` posts and reels here automatically.
            </p>
          </div>
          <a
            href={feed.reelsUrl}
            target="_blank"
            rel="noreferrer"
            className="px-5 py-2.5 rounded bg-[#EFECE4] hover:bg-[#111111] hover:text-[#F8F6F0] active:scale-95 text-xs font-bold uppercase tracking-wider transition-all shrink-0"
          >
            Open @aapsarha Reels →
          </a>
        </div>
      )}
    </section>
  );
}
