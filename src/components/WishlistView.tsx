import { ArrowSquareOut, Gift } from '@phosphor-icons/react';
import { useTranslation } from 'react-i18next';
import { WishItem } from '../types';

// Wishlists come from the URL or from other participants: only ever render real web links
function isSafeUrl(value: string) {
  try {
    return [`http:`, `https:`].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

export function WishlistView({ name, items }: { name: string, items: WishItem[] }) {
  const { t } = useTranslation();

  return (
    <div className="mt-6">
      <h2 className="flex items-center gap-2 mb-3 text-lg font-bold text-red-700">
        <Gift size={22} weight="bold"/>
        {t('pairing.wishlistTitle', { name })}
      </h2>
      {items.length === 0 ? (
        <p className="p-3 bg-gray-50 rounded-lg text-gray-500">{t('online.emptyWishlist', { name })}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item, index) => (
            <li key={index} className="flex items-baseline justify-between gap-3 p-3 bg-gray-50 rounded-lg text-gray-700">
              <span className="min-w-0 break-words">{item.text}</span>
              <span className="flex flex-none items-center gap-3">
                {item.price && <span className="text-gray-500">{item.price}</span>}
                {item.url && isSafeUrl(item.url) && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-blue-500 underline"
                  >
                    {t('pairing.wishlistLink')}
                    <ArrowSquareOut size={14} weight="bold"/>
                  </a>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
