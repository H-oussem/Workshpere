import { useEffect, useLayoutEffect, useRef } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import ChatEmptyState from '../components/messages/ChatEmptyState';
import MessageThread from '../components/messages/MessageThread';
import MessagesSubSidebar from '../components/messages/MessagesSubSidebar';
import GroupMembersModal from '../components/messages/GroupMembersModal';
import NewMessageModal from '../components/messages/NewMessageModal';
import useAuthStore from '../store/authStore';
import useMessagesStore from '../store/messagesStore';

function ChatWorkspace() {
  const { setSubSidebarContent } = useOutletContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((state) => state.user);
  const activeChannelId = useMessagesStore((state) => state.activeChannelId);
  const error = useMessagesStore((state) => state.error);
  const clearError = useMessagesStore((state) => state.clearError);
  const fetchChannels = useMessagesStore((state) => state.fetchChannels);
  const openDm = useMessagesStore((state) => state.openDm);
  const setActiveChannel = useMessagesStore((state) => state.setActiveChannel);
  const deactivateChannel = useMessagesStore((state) => state.deactivateChannel);
  const dmOpenInFlightRef = useRef(null);

  useLayoutEffect(() => {
    if (!user?.id) return undefined;
    setSubSidebarContent(<MessagesSubSidebar currentUserId={user.id} />);
    return () => setSubSidebarContent(null);
  }, [user?.id, setSubSidebarContent]);

  useEffect(() => {
    if (!user?.id) return undefined;
    fetchChannels();
    return () => deactivateChannel();
  }, [user?.id, fetchChannels, deactivateChannel]);

  useEffect(() => {
    const dmUserId = searchParams.get('dmUserId');
    if (!dmUserId || !user?.id) return;

    const targetId = Number(dmUserId);
    if (Number.isNaN(targetId) || targetId === Number(user.id)) {
      setSearchParams({}, { replace: true });
      return;
    }

    const requestKey = `${user.id}:${targetId}`;
    if (dmOpenInFlightRef.current === requestKey) return;
    dmOpenInFlightRef.current = requestKey;

    openDm(targetId).finally(() => {
      if (dmOpenInFlightRef.current === requestKey) {
        dmOpenInFlightRef.current = null;
      }
      setSearchParams({}, { replace: true });
    });
  }, [searchParams, user?.id, openDm, setSearchParams]);

  useEffect(() => {
    const channelId = searchParams.get('channelId');
    if (!channelId || !user?.id) return;

    const targetId = Number(channelId);
    if (Number.isNaN(targetId)) {
      setSearchParams({}, { replace: true });
      return;
    }

    setActiveChannel(targetId);
    setSearchParams({}, { replace: true });
  }, [searchParams, user?.id, setActiveChannel, setSearchParams]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {error && !activeChannelId && (
        <div className="flex items-center justify-between border-b border-stone-200/60 bg-semantic-error/5 px-4 py-2">
          <p className="text-sm text-semantic-error">{error}</p>
          <button
            type="button"
            onClick={clearError}
            className="text-xs font-medium text-semantic-error hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mobile: channel list full-width when no active channel */}
      <div className="flex min-h-0 flex-1 flex-col lg:hidden">
        {!activeChannelId ? (
          user?.id ? <MessagesSubSidebar currentUserId={user.id} /> : null
        ) : (
          <MessageThread channelId={activeChannelId} showMobileBack />
        )}
      </div>

      {/* Desktop: thread in main pane; list lives in SubSidebar */}
      <div className="hidden min-h-0 flex-1 flex-col lg:flex">
        {activeChannelId ? (
          <MessageThread channelId={activeChannelId} />
        ) : (
          <ChatEmptyState />
        )}
      </div>

      <NewMessageModal />
      <GroupMembersModal />
    </div>
  );
}

export default ChatWorkspace;
