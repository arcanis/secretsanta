import "@fontsource/dancing-script/700.css";
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { ArrowClockwise, ArrowLeft, Check, FloppyDisk, Info } from '@phosphor-icons/react';
import { Layout } from '../components/Layout';
import { MenuItem } from '../components/SideMenu';
import { PostCard } from '../components/PostCard';
import { WishlistView } from '../components/WishlistView';
import { WishlistEditor, cleanWishlist } from '../components/WishlistEditor';
import { ApiError, getParticipant, ParticipantResponse, updateParticipant } from '../utils/api';
import { WishItem } from '../types';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export function OnlineParticipant() {
  const { t } = useTranslation();
  const { token = '' } = useParams();

  const [data, setData] = useState<ParticipantResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [hint, setHint] = useState('');
  const [wishlist, setWishlist] = useState<WishItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');

  const load = useCallback(async (resetForm: boolean) => {
    setRefreshing(true);
    try {
      const response = await getParticipant(token);
      setData(response);
      if (resetForm) {
        setHint(response.me.hint ?? '');
        setWishlist(response.me.wishlist.length > 0 ? response.me.wishlist : [{ text: '' }]);
      }
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? t('online.notFound') : t('online.loadError'));
    } finally {
      setRefreshing(false);
    }
  }, [token, t]);

  useEffect(() => {
    load(true);
  }, [load]);

  // Warn before leaving with unsaved changes
  useEffect(() => {
    if (!dirty)
      return;

    const handler = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const handleSave = async () => {
    setSaveState('saving');
    try {
      const saved = await updateParticipant(token, { hint: hint.trim() || undefined, wishlist: cleanWishlist(wishlist) });
      setHint(saved.hint ?? '');
      setWishlist(saved.wishlist.length > 0 ? saved.wishlist : [{ text: '' }]);
      setDirty(false);
      setSaveState('saved');
      setTimeout(() => setSaveState(state => state === 'saved' ? 'idle' : state), 2500);
    } catch {
      setSaveState('error');
    }
  };

  const menuItems = [
    <MenuItem key={`back`} to="/" icon={<ArrowLeft weight={`bold`}/>}>
      {t('pairing.startYourOwn')}
    </MenuItem>
  ];

  if (error) {
    return (
      <div className="min-h-screen bg-red-700 flex items-center justify-center p-4">
        <div className="text-xl text-white text-center">{error}</div>
      </div>
    );
  }

  return (
    <Layout menuItems={menuItems}>
      {data && <>
        <div className="lg:flex-[6_6_0%]">
          <PostCard>
            <h1 className="text-3xl font-bold mb-6 text-center text-red-700">
              {t('pairing.title')}
            </h1>
            <p className="mb-6 text-center text-gray-600">
              <Trans
                i18nKey="pairing.assignment"
                components={{ name: <span className="font-semibold">{data.me.name}</span> }}
              />
            </p>
            <div className="text-6xl sm:text-8xl font-bold text-center p-6 font-dancing-script break-words">
              {data.receiver.name}
            </div>

            {(data.receiver.hint || data.event.instructions) && (
              <div className="mt-6 flex p-4 bg-gray-50 rounded-lg leading-6 text-gray-600 whitespace-pre-wrap">
                <div className="mr-4">
                  <Info size={24}/>
                </div>
                <div className="space-y-2 min-w-0 break-words">
                  {data.receiver.hint && <p>{data.receiver.hint}</p>}
                  {data.event.instructions && <p>{data.event.instructions}</p>}
                </div>
              </div>
            )}

            <WishlistView name={data.receiver.name} items={data.receiver.wishlist}/>

            <button
              onClick={() => load(false)}
              disabled={refreshing}
              className="mt-3 flex items-center gap-2 text-blue-500 hover:underline disabled:opacity-50"
            >
              <ArrowClockwise size={16} weight="bold" className={refreshing ? 'animate-spin' : ''}/>
              {t('online.refresh')}
            </button>
          </PostCard>
        </div>

        <div className="lg:flex-[5_5_0%]">
          <PostCard>
            <h2 className="text-xl font-bold mb-2 text-red-700">{t('online.myWishlistTitle')}</h2>
            <p className="mb-4 text-xs text-gray-500">{t('online.myWishlistHelp')}</p>

            <label className="block text-sm font-medium text-gray-700 mb-2">
              {t('rules.hintLabel')}
            </label>
            <input
              type="text"
              value={hint}
              maxLength={500}
              onChange={(e) => { setHint(e.target.value); setDirty(true); }}
              placeholder={t('rules.hintPlaceholder')}
              className="w-full mb-4 p-2 border rounded"
            />

            <label className="block text-sm font-medium text-gray-700 mb-2">
              {t('rules.wishlistLabel')}
            </label>
            <WishlistEditor items={wishlist} onChange={(items) => { setWishlist(items); setDirty(true); }}/>

            <button
              onClick={handleSave}
              disabled={saveState === 'saving'}
              className="mt-4 w-full p-2 bg-green-500 text-white rounded hover:bg-green-600 disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {saveState === 'saved' ? <Check size={20} weight="bold"/> : <FloppyDisk size={20} weight="bold"/>}
              {t(saveState === 'saving' ? 'online.saving' : saveState === 'saved' ? 'online.saved' : 'online.save')}
            </button>
            {saveState === 'error' && (
              <p className="mt-2 text-sm text-red-700">{t('online.saveError')}</p>
            )}
            {dirty && saveState !== 'error' && (
              <p className="mt-2 text-xs text-gray-500">{t('online.unsaved')}</p>
            )}
          </PostCard>
        </div>
      </>}
    </Layout>
  );
}
