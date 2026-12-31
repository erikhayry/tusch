Feature: A new comic with the same characters

  @REQ-499-1
  Scenario: The workspace offers a new episode with these characters
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page and choose "New episode"
    Then the "New comic" dialog opens over the comic on "New episode", with "Characters from" and the comic's title at the top, and its characters
  @REQ-499-2
  Scenario: The earlier comic's style and format are chosen, and I can change them
    Given I made a comic in the "Noir" style in the format "Pages"
    When I start a new comic with its characters
    Then "Noir" and "Pages" are chosen on the form
    When I choose "Manga" and make the comic
    Then the new comic is in the "Manga" style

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

  @REQ-581-1
  Scenario: Writing it yourself is offered for a new comic with these characters
    Given I made a comic from the article "https://example.com/article"
    When I start a new comic with its characters and choose "Write it yourself"
    Then the form shows "Characters from" and the comic's title, "Title", the comic style and the image format
    And it has no "Continue the story" or "New story" choice, no URL, story, number of panels or instructions field, and no "Needs an OpenAI key" note

  @REQ-581-2
  Scenario: A comic I write from an earlier one starts with its characters and no panels
    Given I made a comic from the article "https://example.com/article"
    And I have not saved an OpenAI key
    When I start a new comic with its characters and write it myself titled "Part Two"
    Then its comic page opens with the title "Part Two" and "No panels yet."
    And it has every earlier character with the same name and look, and no character images

  @REQ-581-3
  Scenario: A comic I write from an earlier one joins its stack in my library
    Given I made a comic from the article "https://example.com/article"
    When I start a new comic with its characters and write it myself titled "Part Two"
    Then I see one stack labelled with the earlier comic's title and "2 episodes"
    And the earlier comic has the same title, characters and panels as before

  @REQ-581-4
  Scenario: A comic I write from an earlier one still needs a title
    Given I made a comic from the article "https://example.com/article"
    When I start a new comic with its characters, choose "Write it yourself", leave "Title" empty and press "Create comic"
    Then "Title" says "Enter a title" and no comic is made

  @REQ-499-3
  Scenario: A custom style is carried over with its description
    Given I made a comic from the article "https://example.com/article" in the "Custom" style, described "Thick ink lines and pastel colours"
    When I start a new comic with its characters
    Then "Custom" is chosen and its description reads "Thick ink lines and pastel colours"

  @REQ-1129-1
  Scenario Outline: A long new episode is written in parts
    Given I made a comic from the article "https://example.com/article"
    When I make a new episode of it with 60 panels as "<story>"
    Then the dialog's footer says "Writing panels 1 to 20 of 60", then each next part, up to "Writing panels 41 to 60 of 60"
    And its workspace lists 60 panels
    And the new comic has every earlier character with the same name and description
    And my library shows both comics as one series

    Examples:
      | story              |
      | Continue the story |
      | New story          |
