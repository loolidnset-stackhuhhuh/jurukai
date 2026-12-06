import { Events } from 'discord.js';
import { getAutoRole } from '../database/autorole.js';

export default {
    name: Events.GuildMemberAdd,

    async execute(member) {
        try {
            const roleIds = await getAutoRole(member.guild.id);

            if (!roleIds.length) return;

            for (const roleId of roleIds) {
                const role = await member.guild.roles.fetch(roleId).catch(() => null);

                if (!role || !role.editable) {
                    console.warn(
                        `[JURUMI] Autorole ${roleId} could not be assigned in ${member.guild.name}.`
                    );
                    continue;
                }

                await member.roles.add(roleId, 'Automatic join role');

                console.log(
                    `[JURUMI] Assigned autorole ${role.name} to ${member.user.tag}.`
                );
            }
        } catch (error) {
            console.error('[JURUMI] Autorole assignment failed:', error);
        }
    }
};
