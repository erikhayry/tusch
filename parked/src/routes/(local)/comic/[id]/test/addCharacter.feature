Feature: Adding characters to a comic I wrote

  @REQ-494-4
  Scenario: I add a character with a name and a look
    Given I wrote a comic myself titled "The Lost Map"
    When I press "Add character" and add "Mira" who looks "Tall woman in her 40s, red coat, grey bob"
    Then the dialog closes and the Characters card shows "Mira" with "Tall woman in her 40s, red coat, grey bob" and "No images yet"
    And she is still there after I reload the page

  @REQ-494-5
  Scenario: A character needs a name and a look
    Given I wrote a comic myself titled "The Lost Map"
    When I press "Add character" and add one with an empty name and an empty look
    Then "Name" says "Enter a name", "Look" says "Describe how they look" and no character is added

  @REQ-494-6
  Scenario: Cancel and Escape add no character
    Given I wrote a comic myself titled "The Lost Map"
    When I press "Add character", type "Mira" and press "Cancel", then do the same and press Escape
    Then the dialog closes each time, focus is back on "Add character" and the comic has no characters

  @REQ-494-7
  Scenario: The cover is drawn from my words
    Given I wrote a comic myself titled "The Lost Map" and added "Mira" who looks "Tall woman in her 40s, red coat, grey bob"
    When I add a cover
    Then the cover shows
    And the AI was given Mira's look exactly as I wrote it

  @REQ-494-8
  Scenario: A comic made from an article has no "Add character"
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page
    Then there is no "Add character" button
