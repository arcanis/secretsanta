import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CloudArrowUp } from "@phosphor-icons/react";
import { createEvent, isOnlineModeAvailable } from "../utils/api";
import { DownloadSimple } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { CopyButton } from "./CopyButton";
import { generateAssignmentLink, generateCSV } from "../utils/links";
import { Group, Participant, ReceiverData } from "../types";
import { GeneratedPairs, generateGenerationHash } from "../utils/generatePairs";

interface SecretSantaLinksProps {
  assignments: GeneratedPairs;
  instructions?: string;
  participants: Record<string, Participant>;
  groups: Record<string, Group>;
  onGeneratePairs: () => void;
}

export function SecretSantaLinks({ assignments, instructions, participants, groups, onGeneratePairs }: SecretSantaLinksProps) {
  const { t } = useTranslation();

  const navigate = useNavigate();
  const [onlineAvailable, setOnlineAvailable] = useState(false);
  const [creatingOnline, setCreatingOnline] = useState(false);
  const [onlineError, setOnlineError] = useState(false);

  useEffect(() => {
    isOnlineModeAvailable().then(setOnlineAvailable);
  }, []);

  const currentHash = generateGenerationHash(participants, groups);
  const hasChanged = currentHash !== assignments.hash;

  const adjustedPairings = assignments.pairings.map(({giver, receiver}): [string, ReceiverData] => [
    participants[giver.id]?.name ?? giver.name,
    {
      name: participants[receiver.id]?.name ?? receiver.name,
      hint: participants[receiver.id]?.hint,
      wishlist: participants[receiver.id]?.wishlist?.filter(item => item.text.trim()),
    },
  ]);

  adjustedPairings.sort((a, b) => {
    return a[0].localeCompare(b[0]);
  });

  const handleExportCSV = () => {
    const csvContent = generateCSV(adjustedPairings.map(([giver, receiver]): [string, string] => [giver, receiver.name]));
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = 'secret-santa-assignments.csv';
    a.click();

    window.URL.revokeObjectURL(url);
  };

  const handleCreateOnline = async () => {
    setCreatingOnline(true);
    setOnlineError(false);

    try {
      const { adminToken } = await createEvent({
        instructions: instructions?.trim() || undefined,
        participants: Object.values(participants).map(({ id, name, hint, wishlist }) => ({ id, name, hint, wishlist })),
        pairings: assignments.pairings.map(({ giver, receiver }) => ({ giverId: giver.id, receiverId: receiver.id })),
      });

      navigate(`/admin/${adminToken}`);
    } catch {
      setOnlineError(true);
      setCreatingOnline(false);
    }
  };

  return <>
    {onlineAvailable && !hasChanged && (
      <div className="mb-2 p-4 bg-green-50 border border-green-300 rounded-lg space-y-2">
        <p className="text-sm text-green-900">{t('online.createHelp')}</p>
        <button
          onClick={handleCreateOnline}
          disabled={creatingOnline}
          className="w-full p-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-60 flex items-center justify-center gap-2"
        >
          <CloudArrowUp size={20} weight="bold" />
          {t(creatingOnline ? 'online.creating' : 'online.create')}
        </button>
        {onlineError && <p className="text-sm text-red-700">{t('online.createError')}</p>}
      </div>
    )}
    {hasChanged && (
      <div className="mb-2 p-3 bg-yellow-100 border border-yellow-400 text-yellow-800 rounded">
        <p className="text-sm">
          {t('links.warningParticipantsChanged')}
        </p>
        <button
          className="mt-2 w-full px-2 py-1 bg-yellow-700/40 rounded hover:bg-yellow-700/50 text-center text-white text-xs"
          onClick={onGeneratePairs}
        >
          {t('links.resetAssignments')}
        </button>
      </div>
    )}
    <div className="p-4 bg-gray-50 rounded-lg">
      <div className="flex space-x-4 items-center mb-4">
        <p className="text-gray-600 text-balance">
          {t('links.shareInstructions')}
        </p>
        <button
          onClick={handleExportCSV}
          className="p-2 bg-green-500 text-white rounded hover:bg-green-600 flex flex-none items-center gap-2"
        >
          <DownloadSimple size={20} weight="bold" />
          {t('links.exportCSV')}
        </button>
      </div>
      <div className="grid grid-cols-[minmax(100px,auto)_1fr] gap-3">
        {adjustedPairings.map(([giver, receiver]) => (
          <React.Fragment key={giver}>
            <span className="font-medium self-center">
              {giver}:
            </span>
            <CopyButton
              textToCopy={() => generateAssignmentLink(giver, receiver, instructions)}
              className="p-2 bg-blue-500 text-white rounded hover:bg-blue-600 flex items-center justify-center gap-2"
            >
              {t('links.copySecretLink')}
            </CopyButton>
          </React.Fragment>
        ))}
      </div>
    </div>
  </>;
}