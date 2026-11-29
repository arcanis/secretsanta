import { Plus, X } from '@phosphor-icons/react';
import { useTranslation } from 'react-i18next';
import { WishItem } from '../types';

interface WishlistEditorProps {
  items: WishItem[];
  onChange: (items: WishItem[]) => void;
}

export function cleanWishlist(items: WishItem[]): WishItem[] {
  return items
    .map(({ text, url, price }): WishItem => ({
      text: text.trim(),
      url: url?.trim() || undefined,
      price: price?.trim() || undefined,
    }))
    .filter(item => item.text);
}

export function WishlistEditor({ items, onChange }: WishlistEditorProps) {
  const { t } = useTranslation();

  const updateWish = (index: number, patch: Partial<WishItem>) => {
    onChange(items.map((item, i) => i === index ? { ...item, ...patch } : item));
  };

  return (
    <div>
      <div className="space-y-2">
        {items.map((item, index) => (
          <div key={index} className="flex flex-wrap gap-2 items-center">
            <input
              type="text"
              value={item.text}
              onChange={(e) => updateWish(index, { text: e.target.value })}
              placeholder={t('rules.wishTextPlaceholder')}
              maxLength={200}
              className="flex-[2_2_12rem] min-w-0 p-2 border rounded"
            />
            <input
              type="url"
              value={item.url ?? ''}
              onChange={(e) => updateWish(index, { url: e.target.value })}
              placeholder={t('rules.wishUrlPlaceholder')}
              maxLength={500}
              className="flex-[2_2_8rem] min-w-0 p-2 border rounded"
            />
            <input
              type="text"
              value={item.price ?? ''}
              onChange={(e) => updateWish(index, { price: e.target.value })}
              placeholder={t('rules.wishPricePlaceholder')}
              maxLength={30}
              className="flex-[1_1_5rem] min-w-0 p-2 border rounded"
            />
            <button
              onClick={() => onChange(items.filter((_, i) => i !== index))}
              className="p-2 text-red-500 hover:text-red-700"
              aria-label={t('rules.removeWish')}
            >
              <X size={20} weight="bold" />
            </button>
          </div>
        ))}
      </div>
      <button
        onClick={() => onChange([...items, { text: '' }])}
        className="mt-2 w-full p-2 bg-blue-500 hover:bg-blue-600 text-white rounded flex items-center justify-center gap-2"
      >
        <Plus size={20} />
        {t('rules.addWish')}
      </button>
    </div>
  );
}
