
import { Events } from 'discord.js';
import { getAutoRole } from '../database/autorole.js';

export default {
    name: Events.GuildMemberAdd,

    async execute(member) {
        try {
            const roleId = await getAutoRole(member.guild.id);

            if (!roleId) return;

            const role = await member.guild.roles.fetch(roleId);

            if (!role || !role.editable) {
                console.warn(
                    `[JURUMI] Autorole could not be assigned in ${member.guild.name}.`
                );
                return;
            }

            await member.roles.add(roleId, 'Automatic join role');

            console.log(
                `[JURUMI] Assigned autorole ${role.name} to ${member.user.tag}.`
            );
        } catch (error) {
            console.error('[JURUMI] Autorole assignment failed:', error);
        }
    }
};
