Feature: A new comic with the same characters

  @REQ-499-1
  Scenario: The comic page offers a new comic with these characters
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page
    Then a "New comic with these characters" link sits beside "View comic"
    And it opens the "Create New Comic" page with "Characters from" and the comic's title at the top

  @REQ-499-2
  Scenario: The earlier comic's style and image format are chosen, and I can change them
    Given I made a comic in the "Noir" style with "Portrait and landscape" images
    When I start a new comic with its characters
    Then "Noir" and "Portrait and landscape" are chosen on the form
    When I choose "Manga" and make the comic
    Then the new comic is in the "Manga" style

  @REQ-499-3
  Scenario: A custom style is carried over with its description
    Given I made a comic from the article "https://example.com/article" in the "Custom" style, described "Thick ink lines and pastel colours"
    When I start a new comic with its characters
    Then "Custom" is chosen and its description reads "Thick ink lines and pastel colours"

  @REQ-499-4
  Scenario: Continuing the story needs no URL or story
    Given I made a comic from the article "https://example.com/article"
    When I start a new comic with its characters
    Then "Continue the story" is chosen over "New story"
    When I make the comic without a URL or a story
    Then its comic page opens
    And the AI was given the earlier comic's panels to continue from

  @REQ-499-5
  Scenario: A new story still needs a URL or a story
    Given I made a comic from the article "https://example.com/article"
    When I start a new comic with its characters, choose "New story" and leave the URL and story empty
    Then I see "Enter a URL, a story, or both. A story is 20–10,000 characters." and no comic is made
    When I add a story and make the comic
    Then its comic page opens
    And the AI was not given the earlier comic's panels

  @REQ-499-6
  Scenario: The characters keep their names and looks
    Given I made a comic from the article "https://example.com/article"
    And I made the first panel's image with the instruction "Give her red hair and a green coat"
    When I make a new comic with its characters
    Then the new comic has every earlier character with the same name and description, red hair and green coat included
    And the AI may add a character the story needs

  @REQ-499-7
  Scenario: The earlier comic is left as it was
    Given I made a comic from the article "https://example.com/article"
    When I make a new comic with its characters
    Then my library lists both comics
    And the earlier comic has the same title, characters and panels as before
