/*
 * Vencord, a modification for Discord's desktop app
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { definePluginSettings } from "@api/Settings";
import { sleep } from "@utils/misc";
import definePlugin, { makeRange, OptionType } from "@utils/types";
import type { Channel } from "@vencord/discord-types";
import { ChannelStore, GuildChannelStore, GuildMemberStore, GuildRoleStore, Menu, PermissionsBits, PermissionStore, RestAPI, SelectedChannelStore, showToast, VoiceStateStore } from "@webpack/common";

const settings = definePluginSettings({
    moveDelay: {
        type: OptionType.SLIDER,
        description: "Segundos de espera entre cada movimentação, pra evitar rate limit do Discord.",
        markers: makeRange(0, 3, 0.25),
        default: 0.5,
        stickToMarkers: false
    }
});

function getVoiceUsers(target: Channel): string[] {
    const guildChannels: { VOCAL: { channel: Channel; }[]; } = GuildChannelStore.getChannels(target.guild_id);
    return guildChannels.VOCAL
        .map(({ channel }) => channel)
        .filter(channel => channel.id !== target.id)
        .flatMap(channel => Object.keys(VoiceStateStore.getVoiceStatesForChannel(channel.id)));
}

async function moveUsers(guildId: string, userIds: string[], targetId: string) {
    const { moveDelay } = settings.store;
    let moved = 0;

    for (const userId of userIds) {
        try {
            await RestAPI.patch({
                url: `/guilds/${guildId}/members/${userId}`,
                body: { channel_id: targetId }
            });
            moved++;
        } catch {
            // ignora falha pontual (ex: usuário já saiu) e segue pros próximos
        }
        if (moveDelay) await sleep(moveDelay * 1000);
    }

    showToast({ text: `Movidos ${moved} de ${userIds.length} usuários.`, variant: moved ? "success" : "critical" });
}

const ChannelContext: NavContextMenuPatchCallback = (children, { channel }: { channel: Channel; }) => {
    if (!channel || (channel.type !== 2 && channel.type !== 13)) return;
    if (!PermissionStore.can(PermissionsBits.MOVE_MEMBERS, channel)) return;

    const users = getVoiceUsers(channel);

    const myChannelId = SelectedChannelStore.getVoiceChannelId();
    const myChannel = myChannelId == null || myChannelId === channel.id ? null : ChannelStore.getChannel(myChannelId);
    const swapChannel = myChannel?.guild_id === channel.guild_id && PermissionStore.can(PermissionsBits.MOVE_MEMBERS, myChannel) ? myChannel : null;
    const usersHere = swapChannel ? Object.keys(VoiceStateStore.getVoiceStatesForChannel(channel.id)) : [];
    const usersWithMe = swapChannel ? Object.keys(VoiceStateStore.getVoiceStatesForChannel(swapChannel.id)) : [];

    if (!users.length && !usersHere.length && !usersWithMe.length) return;

    const roleIds = new Set<string>();
    for (const userId of users)
        GuildMemberStore.getMember(channel.guild_id, userId)?.roles.forEach(id => roleIds.add(id));
    const roles = GuildRoleStore.getSortedRoles(channel.guild_id).filter(role => roleIds.has(role.id));

    children.splice(-1, 0, (
        <Menu.MenuItem id="vc-mass-move" label="Mover em massa">
            {users.length > 0 && (
                <Menu.MenuItem
                    id="vc-mass-move-everyone"
                    label={`Mover todo mundo pra cá (${users.length})`}
                    action={() => void moveUsers(channel.guild_id, users, channel.id)}
                />
            )}
            {swapChannel && usersHere.length > 0 && (
                <Menu.MenuItem
                    id="vc-mass-move-pull"
                    label={`Puxar esse canal pra mim (${usersHere.length})`}
                    action={() => void moveUsers(channel.guild_id, usersHere, swapChannel.id)}
                />
            )}
            {swapChannel && usersWithMe.length > 0 && (
                <Menu.MenuItem
                    id="vc-mass-move-push"
                    label={`Mover minha call pra cá (${usersWithMe.length})`}
                    action={() => void moveUsers(channel.guild_id, usersWithMe, channel.id)}
                />
            )}
            {roles.length > 0 && (
                <Menu.MenuItem id="vc-mass-move-role" label="Mover cargo pra cá">
                    {roles.map(role => (
                        <Menu.MenuItem
                            key={role.id}
                            id={`vc-mass-move-role-${role.id}`}
                            label={role.name}
                            action={() => void moveUsers(
                                channel.guild_id,
                                users.filter(userId => GuildMemberStore.getMember(channel.guild_id, userId)?.roles.includes(role.id)),
                                channel.id
                            )}
                        />
                    ))}
                </Menu.MenuItem>
            )}
        </Menu.MenuItem>
    ));
};

export default definePlugin({
    name: "MassMover",
    description: "Clique com o botão direito num canal de voz pra puxar todo mundo, um cargo específico, ou trocar com a sua própria call. Atenção: o Discord pode marcar como suspeita uma conta que automatiza muitas ações, use com moderação.",
    authors: [{ name: "Equicord", id: 0n }],
    tags: ["Voice", "Servers"],
    settings,

    contextMenus: {
        "channel-context": ChannelContext
    }
});
