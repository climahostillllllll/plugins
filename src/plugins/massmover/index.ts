import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { RestAPI } from "@api/RestAPI";
import { definePluginSettings } from "@api/Settings";
import { ChannelStore, GuildStore, UserStore, VoiceStateStore } from "@api/Stores";
import { PermissionsBits } from "@utils/constants";
import { showToast } from "@utils/native";
import definePlugin, { OptionType } from "@utils/types";

const settings = definePluginSettings({
    moveDelay: {
        type: OptionType.SLIDER,
        description: "Segundos de espera entre cada movimentação, pra evitar rate limit do Discord.",
        markers: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3],
        default: 0.5,
        stickToMarkers: false,
    },
});

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function getUsersInChannel(channelId: string): string[] {
    return VoiceStateStore.getVoiceStatesForChannel(channelId)
        .map(vs => String((vs as any)?.user_id ?? (vs as any)?.id ?? ""))
        .filter(Boolean);
}

// Todo mundo que está em outros canais de voz do mesmo servidor, menos o canal alvo.
function getOtherVoiceUsers(guildId: string, targetChannelId: string): string[] {
    const voiceChannels = ChannelStore.getChannels(guildId)
        .filter(ch => (ch.type === 2 || ch.type === 13) && ch.id !== targetChannelId);

    const ids = new Set<string>();
    for (const ch of voiceChannels) {
        for (const uid of getUsersInChannel(ch.id)) ids.add(uid);
    }
    return Array.from(ids);
}

function getMyVoiceChannel(guildId: string): { id: string; } | undefined {
    const meId = UserStore.getCurrentUser()?.id;
    if (!meId) return undefined;
    const vs = VoiceStateStore.getVoiceStateForUser(meId) as { channel_id?: string; } | undefined;
    if (!vs?.channel_id) return undefined;
    const channel = ChannelStore.getChannel(vs.channel_id);
    if (!channel || channel.guild_id !== guildId) return undefined;
    return { id: channel.id };
}

async function moveUsers(guildId: string, userIds: string[], targetId: string): Promise<void> {
    const { moveDelay } = settings.store;
    let moved = 0;

    for (const userId of userIds) {
        try {
            await RestAPI.patch({
                url: `/guilds/${guildId}/members/${userId}`,
                body: { channel_id: targetId },
            });
            moved++;
        } catch {
            // ignora falha pontual (ex: usuário já saiu) e segue pros próximos
        }
        if (moveDelay) await sleep(moveDelay * 1000);
    }

    showToast?.(`Movidos ${moved} de ${userIds.length} usuários.`, moved ? "success" : "critical");
}

const ChannelContext: NavContextMenuPatchCallback = (children, { channelId, guildId }) => {
    if (!channelId || !guildId) return;
    const channel = ChannelStore.getChannel(channelId);
    if (!channel || (channel.type !== 2 && channel.type !== 13)) return;
    if (!PermissionsBits || !PermissionsBits.MOVE_MEMBERS) return;

    const guild = GuildStore.getGuild(guildId) as { members?: any[]; roles?: any[]; } | undefined;

    const users = getOtherVoiceUsers(guildId, channelId);

    const myChannel = getMyVoiceChannel(guildId);
    const swapChannel = myChannel && myChannel.id !== channelId ? myChannel : undefined;
    const usersHere = swapChannel ? getUsersInChannel(channelId) : [];
    const usersWithMe = swapChannel ? getUsersInChannel(swapChannel.id) : [];

    if (!users.length && !usersHere.length && !usersWithMe.length) return;

    // Monta a lista de cargos de quem está nos outros canais, pra poder mover só quem tem um cargo escolhido.
    const roleIds = new Set<string>();
    if (guild?.members) {
        for (const uid of users) {
            const member = guild.members.find((m: any) => String(m?.user?.id ?? m?.user_id ?? "") === uid);
            (member?.roles ?? []).forEach((rid: string) => roleIds.add(rid));
        }
    }
    const roles = (guild?.roles ?? [])
        .filter((r: any) => roleIds.has(String(r?.id ?? "")))
        .sort((a: any, b: any) => (b?.position ?? 0) - (a?.position ?? 0));

    children.splice(-1, 0, {
        id: "vc-mass-move",
        label: "Mover em massa",
        children: [
            ...(users.length > 0 ? [{
                id: "vc-mass-move-everyone",
                label: `Mover todo mundo pra cá (${users.length})`,
                onClick: () => void moveUsers(guildId, users, channelId),
            }] : []),
            ...(swapChannel && usersHere.length > 0 ? [{
                id: "vc-mass-move-pull",
                label: `Puxar esse canal pra mim (${usersHere.length})`,
                onClick: () => void moveUsers(guildId, usersHere, swapChannel.id),
            }] : []),
            ...(swapChannel && usersWithMe.length > 0 ? [{
                id: "vc-mass-move-push",
                label: `Mover minha call pra cá (${usersWithMe.length})`,
                onClick: () => void moveUsers(guildId, usersWithMe, channelId),
            }] : []),
            ...(roles.length > 0 ? [{
                id: "vc-mass-move-role",
                label: "Mover cargo pra cá",
                children: roles.map((role: any) => ({
                    id: `vc-mass-move-role-${role.id}`,
                    label: String(role.name),
                    onClick: () => void moveUsers(
                        guildId,
                        users.filter(uid => {
                            const member = guild?.members?.find((m: any) => String(m?.user?.id ?? m?.user_id ?? "") === uid);
                            return (member?.roles ?? []).includes(role.id);
                        }),
                        channelId,
                    ),
                })),
            }] : []),
        ],
    });
};

export default definePlugin({
    name: "MassMover",
    description: "Clique com o botão direito num canal de voz pra puxar todo mundo, um cargo específico, ou trocar com a sua própria call. Atenção: o Discord pode marcar como suspeita uma conta que automatiza muitas ações, use com moderação.",
    authors: [{ name: "Equicord", id: "0" }],
    tags: ["Voice", "Servers"],
    isVencord: true,
    settings,

    contextMenus: {
        "channel-context": ChannelContext,
    },
});
