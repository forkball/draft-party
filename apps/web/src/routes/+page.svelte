<script lang="ts">
  import RoomList from "#lib/components/RoomList.svelte";
  import { sampleOpenLobbies, sampleYourRooms } from "#lib/sample-rooms.ts";
</script>

<svelte:head>
  <title>Draft Party</title>
</svelte:head>

<h1>Draft Party</h1>
<p>Run live auction drafts with your friends, then let people vote on who drafted best.</p>

<h2>Your rooms</h2>
<RoomList rooms={sampleYourRooms} empty="You haven't joined any rooms yet." />

<h2>Open lobbies</h2>
<RoomList rooms={sampleOpenLobbies} empty="No public rooms are waiting for players right now." />

<p><small>These rooms are sample data until the room API is built.</small></p>
