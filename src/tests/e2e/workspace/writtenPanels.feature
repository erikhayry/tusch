Feature: Writing panels myself

  @REQ-524-1
  Scenario: "Add panel" asks what happens in the picture
    Given I wrote a comic myself titled "The Lost Map"
    When I press "Add panel" on the comic page
    Then I see the "Add panel" popup with the field "What happens in the picture?", an "Add panel" button and a "Cancel" button

  @REQ-524-2
  Scenario: My panel is added without the AI
    Given I wrote a comic myself titled "The Lost Map"
    And I have not saved an OpenAI key
    When I add a panel with "Mira unfolds an old map on a kitchen table"
    Then the new panel shows in the storyboard
    And the right panel shows "Mira unfolds an old map on a kitchen table" as its scene, with no time of day, season or year

  @REQ-524-3
  Scenario: A panel needs a picture description
    Given I wrote a comic myself titled "The Lost Map"
    When I press "Add panel" and add it with "What happens in the picture?" empty
    Then the field says "Describe what happens in the picture" and no panel is added

  @REQ-524-4
  Scenario: I add a speech bubble for a character
    Given I wrote a comic myself with the character "Mira" and one panel
    When I open the panel and add a speech bubble for "Mira" saying "This map is older than the house"
    Then the panel shows Mira saying "This map is older than the house", also after I reload the page
    And the comic reader shows it as her speech bubble

  @REQ-524-5
  Scenario: I change what happens in the picture
    Given I wrote a comic myself with one panel
    When I edit its scene to "Mira hides the map under the floor"
    Then the panel shows "Mira hides the map under the floor" as the scene

  @REQ-524-6
  Scenario: The panel image is drawn from my words
    Given I wrote a comic myself with the character "Mira", who looks "Tall woman in her 40s, red coat, grey bob", and one panel with a caption and a speech bubble
    When I make the panel's image
    Then the image shows
    And the AI was given the scene, the caption, the speech bubble and Mira's look exactly as I wrote them, and no place, year, season or time of day

  @REQ-524-7
  Scenario: An image instruction does not rewrite my character
    Given I wrote a comic myself with the character "Mira", who looks "Tall woman in her 40s, red coat, grey bob", and two panels
    When I make the first panel's image with the instruction "Give her red hair and a green coat"
    And I make the second panel's image
    Then the AI gets Mira's look exactly as I wrote it
