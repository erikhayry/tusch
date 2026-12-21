Feature: My saved styles

  @REQ-604-1
  Scenario: Save a generated style
    Given I generated a style from "moody 90s neon cyberpunk" on the "Create New Comic" page
    When I press the "Save style" button
    Then a card with the style's name, its description and its example picture appears under "Your styles", after "Stained glass" and before "Custom", and it is chosen
    And the "Custom" card is back to an empty frame with an empty "Describe your style"
    And the card is still there after I reload the page

  @REQ-604-2
  Scenario: "Save style" appears only after a style is generated
    When I choose the "Custom" comic style on the "Create New Comic" page and type my own description
    Then there is no "Save style" button
    When I press the "Generate style" button
    Then "Save style" appears below the description

  @REQ-604-3
  Scenario: Make a comic in a saved style
    Given I saved a style from "moody 90s neon cyberpunk"
    When I choose its card and make a comic from the article "https://example.com/article"
    Then the comic's cover and panel images are made with the saved description in place of a preset style
    And its Cover and settings show the style "Custom" with that description under it

  @REQ-604-4
  Scenario: Delete a saved style after confirming
    Given I saved a style from "moody 90s neon cyberpunk" and made a comic in it
    When I choose "Delete style" from its card's menu
    Then a dialog says comics already made in it are not changed
    When I confirm
    Then its card is gone, also after a reload, and "Anime" is chosen
    And the comic still shows the style "Custom" with the saved description

  @REQ-604-5
  Scenario: Cancelling the delete keeps the style
    Given I saved a style from "moody 90s neon cyberpunk"
    When I press "Delete style" for it and cancel
    Then its card is still there
