/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { addProfileBadge, BadgePosition, ProfileBadge, removeProfileBadge } from "@api/Badges";
import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import { Heading } from "@components/Heading";
import { DeleteIcon, PlusIcon } from "@components/Icons";
import { EquicordDevs } from "@utils/constants";
import { classNameFactory } from "@utils/css";
import definePlugin, { OptionType } from "@utils/types";
import { TextInput, useState } from "@webpack/common";

const cl = classNameFactory("vc-custom-badge-");

interface BadgeUser {
    id: string;
    image: string;
    tooltip: string;
}

function BadgeUsersComponent() {
    const [users, setUsers] = useState<BadgeUser[]>(
        () => (settings.store.badgeUsers as BadgeUser[]) || []
    );

    const update = (next: BadgeUser[]) => {
        setUsers(next);
        settings.store.badgeUsers = next;
    };

    return (
        <section>
            <Heading>Insígnias Personalizadas</Heading>
            <p className={cl("hint")}>
                Adicione pessoas e suas insígnias. Reinicie o Discord após alterar.
            </p>
            {users.map((user, i) => (
                <div key={i} className={cl("card")}>
                    <div className={cl("fields")}>
                        <TextInput
                            value={user.id}
                            onChange={v => update(users.map((u, j) => j === i ? { ...u, id: v } : u))}
                            placeholder="ID do Discord (ex: 123456789012345678)"
                        />
                        <TextInput
                            value={user.image}
                            onChange={v => update(users.map((u, j) => j === i ? { ...u, image: v } : u))}
                            placeholder="URL da imagem (ex: https://i.imgur.com/foto.png)"
                        />
                        <TextInput
                            value={user.tooltip}
                            onChange={v => update(users.map((u, j) => j === i ? { ...u, tooltip: v } : u))}
                            placeholder="Texto ao passar o mouse (ex: Dono, Admin, VIP)"
                        />
                    </div>
                    <Button
                        className={cl("remove")}
                        variant="secondary"
                        onClick={() => update(users.filter((_, j) => j !== i))}
                        size="min"
                    >
                        <DeleteIcon />
                    </Button>
                </div>
            ))}
            <Button
                onClick={() => update([...users, { id: "", image: "", tooltip: "" }])}
                className={cl("add")}
                size="medium"
                variant="secondary"
            >
                <PlusIcon /> Adicionar pessoa
            </Button>
        </section>
    );
}

const settings = definePluginSettings({
    badgeUsers: {
        description: "Lista de insígnias personalizadas",
        type: OptionType.COMPONENT,
        default: [] as BadgeUser[],
        component: BadgeUsersComponent,
    },
});

const registeredBadges: ProfileBadge[] = [];

export default definePlugin({
    name: "CustomBadge",
    description: "Adiciona insígnias personalizadas no perfil de qualquer usuário",
    authors: [EquicordDevs.Wolfie],
    settings,

    start() {
        const users = (settings.store.badgeUsers as BadgeUser[]) || [];

        for (const user of users) {
            if (!user.id || !user.image) continue;

            const badge: ProfileBadge = {
                id: `custom-badge-${user.id}`,
                description: user.tooltip || "Custom Badge",
                iconSrc: user.image,
                position: BadgePosition.START,
                props: {
                    style: {
                        borderRadius: "50%",
                        transform: "scale(0.9)",
                    },
                },
                shouldShow: ({ userId }) => userId === user.id,
            };

            addProfileBadge(badge);
            registeredBadges.push(badge);
        }
    },

    stop() {
        for (const badge of registeredBadges) {
            removeProfileBadge(badge);
        }
        registeredBadges.length = 0;
    },
});
