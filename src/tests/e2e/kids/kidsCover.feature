Feature: A kids comic's cover

  A kids comic opens on its cover, drawn from everything the child wrote and redrawn by talking
  to the AI, with the way on to panel 1 (docs/v2/ux-proposal.md, "Kids mode").

  Background:
    Given a grown-up set up the OpenAI key and models in Settings
    And I started a kids comic titled "The Brave Cat" with "Mira" and "Cat"

  @REQ-758-1
  Scenario: A kids comic opens on its cover
    When I open the comic's own address
    Then the screen is titled "The Brave Cat · Cover" and offers "Draw my cover"

  @REQ-758-2
  Scenario: The cover is drawn from the child's words alone
    When I write "The cat climbs the tall tree to save the kite" as what happens
    And I open the comic's own address and press "Draw my cover"
    Then the cover shows its picture
    And the cover was asked for as a kids picture with "The cat climbs the tall tree to save the kite" and no instructions

  @REQ-758-3
  Scenario: The child redraws the cover and keeps the new one
    Given I drew my cover
    When I say "Make the sky pink" to the AI and press "Redraw my picture"
    Then the last picture and the new one show side by side
    When I pick "Keep the new one" under the pictures
    Then only the new cover shows, and I can talk to the AI again

  @REQ-758-4
  Scenario: The cover leads to panel 1, and panel 1 back to the cover
    When I open the comic's own address and follow "Next panel"
    Then the screen is titled "The Brave Cat · Panel 1 of 1" with nothing written yet
    When I go to "Previous panel"
    Then the screen is titled "The Brave Cat · Cover" and offers "Draw my cover"
