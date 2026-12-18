Feature: Creating a comic

  @REQ-105-1
  Scenario: A comic keeps and shows the story it was made from
    When I make a comic from a story
    And I reload its comic page
    Then its "Source" shows the story and no link
    When I make a comic from the article "https://example.com/article" and a story
    Then its "Source" shows the link and the story

  @REQ-372-4
  Scenario: Comic settings show the instructions read-only
    When I make a comic with the instructions "Make it funny"
    Then its "Comic settings" show "Instructions" "Make it funny", not as a field I can edit
    And a comic made without instructions shows no "Instructions" there
