# Brush & Seek

Brush & Seek is a 2D multiplayer browser game where Hiders paint themselves into pictures and Seekers try to spot them.

## Language

**Seeker**:
A player whose objective is to find every Hider before search time runs out.

**Hider**:
A player whose objective is to avoid detection by hiding in an image and painting their camouflage.

**Newcomer**:
A player with no completed matches in the current Lobby.

**Seeker share**:
The fraction of a player’s completed matches in this Lobby in which they were assigned Seeker.

**Lobby Host**:
The player who sets the number of Seeker and Hider slots and appoints the image picker when there are multiple Seekers.

**Empty Lobby**:
A Lobby with seats held for returning players and nobody connected.

**Lobby join order**:
The order in which players first took their current seats in the Lobby. Reconnecting to the same seat preserves its place.

**Lobby seat grace period**:
The time a disconnected player keeps their place while someone else remains connected in the Lobby.

**Host grace period**:
The time a disconnected Lobby Host has to return before another player can take over. It continues across Match phases.

**Image picker**:
The Seeker who chooses and confirms the four pictures for both teams.

**Picker grace period**:
The time a disconnected image picker has to return before the other Seeker can take over.

**Hiding Spot**:
The picture and position of a Hider’s Hip Anchor. Each Hider has a distinct Hiding Spot.

**Hip Anchor**:
The point midway between a Hider’s hips that stays in place as they turn or change Pose.

**Hider Silhouette**:
The Hider’s visible body, which acts as one painting canvas. Gaps between limbs lie outside the silhouette.

**Pose**:
One of the predefined body positions a Hider can choose to change the shape of their Hider Silhouette.

**Facing**:
The left or right direction of a Hider’s silhouette before rotation. Flipping changes Facing while keeping the same Pose.

**Camouflage**:
The freehand paint a Hider applies to blend into the image. Each mark stays on the body part it covers as the Hider changes Pose.

**Sound Cue**:
A brief directional sound from each unfound Hider at set points in Search. A Seeker hears cues only from Hiders in the image they are viewing.

**Search act**:
One of five stretches of Search with a distinct atmosphere. All five share the same rules for hiding and guessing.

**Paper body horror**:
A caught Hider’s private scene in Feeding Time or The Final Breath. A paper likeness folds or tears in ways that suggest an impossible injury.
