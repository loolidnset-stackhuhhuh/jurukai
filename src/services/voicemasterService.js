
import {
    ChannelType,
    PermissionFlagsBits
} from 'discord.js';

import {
    getVoiceMasterSettings,
    saveVoiceMasterRoom,
    getVoiceMasterRoom,
    updateVoiceMasterRoomOwner,
    deleteVoiceMasterRoom,
    getGuildVoiceMasterRooms
} from '../database/voicemaster.js';

export async function createVoiceMasterRoom(member, settings) {
    const guild = member.guild;

    const category = guild.channels.cache.get(settings.category_id);

    if (!category) {
        throw new Error('VoiceMaster category no longer exists.');
    }

    const room = await guild.channels.create({
        name: `${member.user.username}'s Room`,
        type: ChannelType.GuildVoice,
        parent: category.id,
        permissionOverwrites: [
            {
                id: guild.roles.everyone.id,
                allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.Connect
                ]
            },
            {
                id: member.id,
                allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.Connect,
                    PermissionFlagsBits.ManageChannels,
                    PermissionFlagsBits.MoveMembers,
                    PermissionFlagsBits.MuteMembers,
                    PermissionFlagsBits.DeafenMembers
                ]
            }
        ],
        reason: 'VoiceMaster temporary voice room'
    });

    try {
        await saveVoiceMasterRoom({
            channelId: room.id,
            guildId: guild.id,
            ownerId: member.id
        });

        await member.voice.setChannel(room);
    } catch (error) {
        await room.delete().catch(() => {});
        await deleteVoiceMasterRoom(room.id).catch(() => {});
        throw error;
    }

    return room;
}

export async function handleVoiceMasterState(oldState, newState) {
    const guild = newState.guild;
    const member = newState.member || oldState.member;

    if (!guild || !member || member.user.bot) return;

    const settings = await getVoiceMasterSettings(guild.id);

    if (!settings) return;

    // Create a room when someone joins Join to Create.
    if (
        newState.channelId &&
        newState.channelId === settings.join_channel_id &&
        oldState.channelId !== newState.channelId
    ) {
        try {
            await createVoiceMasterRoom(member, settings);
        } catch (error) {
            console.error('[JURUKAI VOICEMASTER] Room creation failed:', error);
        }

        return;
    }

    // Clean up empty temporary rooms.
    if (oldState.channelId) {
        const oldRoom = await getVoiceMasterRoom(oldState.channelId);

        if (oldRoom) {
            const channel = guild.channels.cache.get(oldState.channelId);

            if (!channel || channel.members.size === 0) {
                await deleteVoiceMasterRoom(oldState.channelId);

                if (channel) {
                    await channel.delete('VoiceMaster room became empty').catch(() => {});
                }

                return;
            }
        }
    }

    // If the owner leaves, transfer ownership to another member.
    if (
        oldState.channelId &&
        oldState.channelId === newState.channelId
    ) {
        return;
    }

    if (oldState.channelId) {
        const room = await getVoiceMasterRoom(oldState.channelId);

        if (room && room.owner_id === member.id) {
            const channel = guild.channels.cache.get(oldState.channelId);

            if (!channel || channel.members.size === 0) return;

            const nextOwner = channel.members.first();

            if (nextOwner) {
                await updateVoiceMasterRoomOwner(
                    channel.id,
                    nextOwner.id
                );

                await channel.permissionOverwrites.edit(nextOwner.id, {
                    ManageChannels: true,
                    MoveMembers: true,
                    MuteMembers: true,
                    DeafenMembers: true
                }).catch(() => {});
            }
        }
    }
}

export async function getOwnedVoiceMasterRoom(member) {
    const channel = member.voice.channel;

    if (!channel) {
        return {
            error: 'You must be in a voice channel to use this button.'
        };
    }

    const room = await getVoiceMasterRoom(channel.id);

    if (!room) {
        return {
            error: 'This is not a Jurukai VoiceMaster room.'
        };
    }

    if (room.owner_id !== member.id) {
        return {
            error: 'Only the room owner can use this control.'
        };
    }

    return {
        channel,
        room
    };
}

export async function claimVoiceMasterRoom(member) {
    const channel = member.voice.channel;

    if (!channel) {
        return {
            error: 'You must be in a voice channel to claim a room.'
        };
    }

    const room = await getVoiceMasterRoom(channel.id);

    if (!room) {
        return {
            error: 'This is not a Jurukai VoiceMaster room.'
        };
    }

    const currentOwner = channel.guild.members.cache.get(room.owner_id);

    if (
        currentOwner &&
        currentOwner.voice.channelId === channel.id
    ) {
        return {
            error: 'The current room owner is still in this channel.'
        };
    }

    await updateVoiceMasterRoomOwner(channel.id, member.id);

    await channel.permissionOverwrites.edit(member.id, {
        ManageChannels: true,
        MoveMembers: true,
        MuteMembers: true,
        DeafenMembers: true
    });

    return {
        success: true,
        channel
    };
}

export async function listVoiceMasterRooms(guildId) {
    return getGuildVoiceMasterRooms(guildId);
}
