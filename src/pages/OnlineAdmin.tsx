import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from '@phosphor-icons/react';
import { Layout } from '../components/Layout';
import { MenuItem } from '../components/SideMenu';
import { PostCard } from '../components/PostCard';
import { CopyButton } from '../components/CopyButton';
import { AdminResponse, ApiError, adminUrl, getAdmin, participantUrl } from '../utils/api';

export function OnlineAdmin() {
  const { t } = useTranslation();
  const { token = '' } = useParams();

  const [data, setData] = useState<AdminResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getAdmin(token)
      .then(setData)
      .catch(err => setError(err instanceof ApiError && err.status === 404 ? t('online.notFound') : t('online.loadError')));
  }, [token, t]);

  const menuItems = [
    <MenuItem key={`back`} to="/" icon={<ArrowLeft weight={`bold`}/>}>
      {t('online.backToPlanner')}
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
      {data && (
        <div className="w-full max-w-2xl mx-auto">
          <PostCard>
            <h1 className="text-2xl font-bold mb-2 text-red-700">{t('online.adminTitle')}</h1>
            <p className="mb-4 text-gray-600">{t('online.adminHelp')}</p>

            <div className="mb-6 p-3 bg-yellow-100 border border-yellow-400 text-yellow-800 rounded text-xs space-y-2">
              <p>{t('online.adminKeepLink')}</p>
              <CopyButton
                textToCopy={adminUrl(token)}
                className="w-full px-2 py-1 bg-yellow-700/40 rounded hover:bg-yellow-700/50 text-white"
              >
                {t('online.copyAdminLink')}
              </CopyButton>
            </div>

            <div className="grid grid-cols-[minmax(80px,auto)_auto_1fr] gap-3 items-center">
              {data.participants.map(participant => (
                <React.Fragment key={participant.token}>
                  <span className="font-medium">{participant.name}</span>
                  <span className={`text-xs ${participant.updatedAt ? 'text-green-700' : 'text-gray-400'}`}>
                    {participant.updatedAt
                      ? t('online.wishCount', { count: participant.wishCount })
                      : t('online.notFilledYet')}
                  </span>
                  <CopyButton
                    textToCopy={participantUrl(participant.token)}
                    className="p-2 bg-blue-500 text-white rounded hover:bg-blue-600 flex items-center justify-center gap-2"
                  >
                    {t('links.copySecretLink')}
                  </CopyButton>
                </React.Fragment>
              ))}
            </div>
          </PostCard>
        </div>
      )}
    </Layout>
  );
}
