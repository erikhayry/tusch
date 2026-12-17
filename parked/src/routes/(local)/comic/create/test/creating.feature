Feature: Creating a comic

  @REQ-105-1
  Scenario: A comic keeps and shows the story it was made from
    When I make a comic from a story
    And I reload its comic page
    Then its "Source" shows the story and no link
    When I make a comic from the article "https://example.com/article" and a story
    Then its "Source" shows the link and the story

  @REQ-008
  Scenario: Making a comic keeps the comics I already have
    Given I made a comic from the article "https://example.com/article"
    When I load the "Create New Comic" page afresh and make another comic
    Then my library lists both comics

  @REQ-372-3
  Scenario: A comic's instructions reach every generation for it
    Given I made a comic with the instructions "Make it funny"
    When I later make a panel image, insert a panel and add a cover
    Then each request carries the comic's instructions, after my global instructions
    And a comic without instructions sends the same requests as before

  @REQ-372-4
  Scenario: Comic settings show the instructions read-only
    When I make a comic with the instructions "Make it funny"
    Then its "Comic settings" show "Instructions" "Make it funny", not as a field I can edit
    And a comic made without instructions shows no "Instructions" there
