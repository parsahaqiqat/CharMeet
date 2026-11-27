-- Loopback-only proof fixture. The production gate needs durable authorizations,
-- session replay protection, confirmed control delivery and revocation.
local jid_bare = require 'util.jid'.bare
local stanza = require 'util.stanza'

local room = assert(os.getenv('CHARMEET_PROOF_ROOM'))
assert(room:match('^occ%-%x+$') and #room == 36)

local public_host = 'meet.jitsi'
local conference_host = 'muc.' .. public_host
local focus_host = 'focus.' .. public_host
local focus = 'focus@auth.' .. public_host
local room_jid = room .. '@' .. conference_host
local state = module:shared('/charmeet-proof/room')
local focus_ns = 'http://jitsi.org/protocol/focus'

local function browser_role(session)
    if session.type ~= 'c2s' or session.host ~= public_host or not session.auth_token
        or session.jitsi_meet_room ~= room then
        return nil
    end
    local user = session.jitsi_meet_context_user
    if not user then return nil end
    if user.id == 'proof-owner' then return 'owner' end
    if user.id == 'proof-invitee' then return 'member' end
    return nil
end

local function deny(event, reason)
    module:log('warn', 'CharMeet proof denied: %s', reason or 'muc-policy')
    event.origin.send(stanza.error_reply(event.stanza, 'cancel', 'not-allowed'))
    return true
end

if module.host == public_host then
    local function gate_focus(event)
        local request = event.stanza
        local target = jid_bare(request.attr.to)
        if target ~= focus_host and target ~= focus then return end
        if request.attr.type == 'result' or request.attr.type == 'error' then return true end
        local conference = request:get_child('conference', focus_ns)
        local role = browser_role(event.origin)
        if target ~= focus_host or not conference or conference.attr.room ~= room_jid or not role then
            return deny(event, 'invalid-focus-request')
        end
        if role == 'owner' then
            if state.requested_by and state.requested_by ~= request.attr.from
                and (state.owner or os.time() <= state.expires_at) then
                return deny(event, 'start-lease-in-use')
            end
            state.requested_by = request.attr.from
            state.expires_at = os.time() + 60
        elseif not state.owner then
            return deny(event, 'waiting-for-owner')
        end
    end
    for _, scope in ipairs({ 'host', 'bare', 'full' }) do
        module:hook('pre-iq/' .. scope, gate_focus, 100)
    end
elseif module.host == conference_host then
    module:hook('muc-room-pre-create', function(event)
        if jid_bare(event.stanza.attr.to) ~= room_jid or jid_bare(event.stanza.attr.from) ~= focus
            or not state.requested_by or os.time() > state.expires_at then
            return deny(event)
        end
    end, 110)

    module:hook('muc-occupant-pre-join', function(event)
        if event.room.jid ~= room_jid then return deny(event) end
        if jid_bare(event.stanza.attr.from) == focus then return end
        local role = browser_role(event.origin)
        if role == 'owner' then
            if event.stanza.attr.from ~= state.requested_by then return deny(event) end
        elseif role ~= 'member' or not state.owner then
            return deny(event)
        end
        event.room:set_affiliation(true, event.occupant.bare_jid, role)
        event.occupant.role = role == 'owner' and 'moderator' or 'participant'
    end, 90)

    module:hook('muc-occupant-joined', function(event)
        if event.room.jid == room_jid and browser_role(event.origin) == 'owner' then
            state.owner = event.occupant.bare_jid
        end
    end)

    module:hook('muc-occupant-left', function(event)
        if event.room.jid == room_jid and event.occupant.bare_jid == state.owner then
            state.owner = nil
            state.requested_by = nil
            state.expires_at = nil
        end
    end)
end
