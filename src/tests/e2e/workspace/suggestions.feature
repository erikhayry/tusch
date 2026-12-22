Feature: Suggestions for a caption, a line or a scene

  @REQ-887-1
  Scenario: "Suggest" shows three other ways to say a caption
    Given I made a comic from the article "https://example.com/article"
    When I press "Suggest" for the first caption of panel 1
    Then "Other ways to say it" lists 3 suggestions, each with a few words on how it differs
    And focus is on the first suggestion

  @REQ-887-2
  Scenario: Picking a suggestion replaces the caption, and Undo takes it back
    Given I made a comic from the article "https://example.com/article"
    When I press "Suggest" for the first caption of panel 1 and pick the first suggestion
    Then the first caption of panel 1 is that suggestion, and the others are as they were
    And focus is on the "Edit" button of that caption
    When I press "Undo" after the suggestion
    Then the first caption of panel 1 is as it was before the suggestion

  @REQ-887-3
  Scenario: A line of speech has "Suggest" too, and keeps its speaker
    Given I made a comic from the article "https://example.com/article"
    When I press "Suggest" for the first line of panel 2 and pick the first suggestion
    Then the first line of panel 2 is that suggestion, said by the same character

  @REQ-887-4
  Scenario: A scene I wrote has "Suggest" too
    Given I wrote a comic myself with one panel
    When I press "Suggest" for the scene of panel 1 and pick the first suggestion
    Then the scene of panel 1 is that suggestion, and focus is in the scene's field

  @REQ-887-5
  Scenario Outline: With nothing to suggest, the text stays as it is
    Given I made a comic from the article "https://example.com/article"
    When I press "Suggest" for the first caption of panel 1 while <trouble>
    Then "Other ways to say it" says <what>, and the caption is as it was

    Examples:
      | trouble                  | what                                                             |
      | the AI has no other ways | "No other ways came up this time. Press Suggest to ask again."   |
      | the AI can't be reached  | "Couldn't reach Tusch. Check your connection, then try again."   |

  @REQ-887-6
  Scenario: Cancel stops the request
    Given I made a comic from the article "https://example.com/article"
    When I press "Suggest" for the first caption of panel 1 while the AI is slow, then press "Cancel"
    Then the request for other ways is stopped, and focus is on that caption's "Suggest" button

  @REQ-887-7
  Scenario: The AI reads the panels around the text and who says it
    Given I made a comic from the article "https://example.com/article"
    When I press "Suggest" for the first line of panel 2
    Then the AI was sent that line, its speaker's name, and panels 1, 2 and 3
