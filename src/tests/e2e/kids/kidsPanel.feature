Feature: Writing a kids panel

  A kids comic's panel screen asks the child to write first, then draw: what happens, who is in
  it and what they say (docs/v2/ux-proposal.md, "Writing a panel").

  Background:
    Given I started a kids comic titled "The Brave Cat" with "Mira" and "Cat"

  @REQ-755-1
  Scenario: A kids panel asks the child to write first, with no grown-up tools
    Then the screen is titled "The Brave Cat · Panel 1 of 1" and shows "1. Write what happens", "2. Who is in it" and "3. What do they say"
    And it has "Library" and "Read my comic" links, and no pages, upload, crop, details or export controls

  @REQ-755-2
  Scenario: Draw my picture waits for five words
    When I write "The cat climbs up" as what happens
    Then "Draw my picture" can't be pressed, and says "Write 1 more word about what happens to draw your picture."
    When I write "The cat climbs up high" as what happens
    Then "Draw my picture" can be pressed

  @REQ-755-3
  Scenario: The picture is drawn from the child's words alone
    Given a grown-up set up the OpenAI key and models in Settings
    When I write "The cat climbs the tall tree to save the kite" as what happens, put "Cat" in the panel and press "Draw my picture"
    Then the panel shows its picture
    And the picture was asked for with my scene and only "Cat", and no instructions

  @REQ-755-4
  Scenario: Who is in it, and a new character written there
    When I put "Mira" in the panel and add a new character "Rex" who looks like "A small green dragon"
    Then "Mira" and "Rex" are in the panel, and "Cat" isn't
    And the stored comic has "Rex" who looks like "A small green dragon"

  @REQ-755-5
  Scenario: The child types speech and boxes of words, and every word counts
    When I write "The cat climbs up" as what happens
    And I add speech "Hold on, I'm coming!" for "Cat" and a box of words "Meanwhile in the park"
    Then the panel keeps the speech and the box of words
    And it says "Your story so far: 12 words"

  @REQ-1078-6
  Scenario: The child changes and removes what they wrote
    Given I added speech "Hold on!" for "Cat" and a box of words "Meanwhile in the park"
    When I change the speech to "I'm coming!"
    Then the panel keeps "I'm coming!", said by "Cat"
    When I press "Remove what Cat says"
    Then only the box of words is left, with focus on the step's heading
    When I press "Remove box of words 1"
    Then the panel has no speech and no box of words, also after a reload

  @REQ-755-6
  Scenario: The child moves between panels, and each keeps its words
    When I write "The cat climbs up" as what happens
    And I add a new panel
    Then the screen is titled "The Brave Cat · Panel 2 of 2" with nothing written yet
    When I go to "Previous panel"
    Then the screen is titled "The Brave Cat · Panel 1 of 2" and what happens is "The cat climbs up"

  @REQ-907-1
  Scenario: A long character name wraps on a phone
    Given I started a kids comic titled "The Brave Cat" with "Bartholomewthelionheartedexplorerofthesevenseas" and "Cat"
    When I look at its first panel on a 320 px wide phone
    Then nothing on the panel is wider than the phone

  @REQ-1106-1
  Scenario Outline: A speaker's long name doesn't widen the page
    Given I started a kids comic titled "The Brave Cat" with "Bartholomewthemagnificentflyingdragonkitten" and "Cat"
    When I add speech "Hello!" for "Bartholomewthemagnificentflyingdragonkitten" on a <width> px wide screen
    Then the page doesn't scroll sideways
    And I can read the whole of the button that removes what they say

    Examples:
      | width |
      | 320   |
      | 390   |
      | 768   |
